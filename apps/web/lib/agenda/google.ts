// Google Agenda (E12, 16/12): login OAuth do advogado, horários ocupados (freeBusy) e evento
// com Google Meet. Chamadas diretas à API REST do Google (sem biblioteca). App OAuth no Google
// Cloud do próprio escritório (README, passo 14). Nada daqui vai para o navegador; tokens nunca
// em log.

import type { Intervalo } from '@crmcore/juridico'

export interface ConfigGoogle {
  clienteId: string
  segredo: string
  /** https://<domínio>/api/v1/agenda/google/retorno (cadastrado no Google Cloud). */
  urlRetorno: string
}

export function lerConfigGoogle(
  env: Record<string, string | undefined> = process.env,
): ConfigGoogle {
  const dominio = (env.DOMINIO_CRM ?? '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
  return {
    clienteId: env.GOOGLE_CLIENT_ID ?? '',
    segredo: env.GOOGLE_CLIENT_SECRET ?? '',
    urlRetorno: dominio ? `https://${dominio}/api/v1/agenda/google/retorno` : '',
  }
}

export const googleConfigurado = (c: ConfigGoogle) =>
  Boolean(c.clienteId && c.segredo && c.urlRetorno)

/** Só o necessário: ver livre/ocupado, criar eventos e saber qual conta Google foi ligada. */
export const ESCOPOS = [
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.events',
  'openid',
  'email',
]

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const REVOGAR = 'https://oauth2.googleapis.com/revoke'
const CALENDAR = 'https://www.googleapis.com/calendar/v3'

/** Endereço da tela de login do Google. `prompt=consent` garante o refresh token. */
export function urlDeLogin(c: ConfigGoogle, state: string): string {
  const p = new URLSearchParams({
    client_id: c.clienteId,
    redirect_uri: c.urlRetorno,
    response_type: 'code',
    scope: ESCOPOS.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  })
  return `${AUTH}?${p}`
}

export class ErroGoogle extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

type Fetch = typeof fetch

async function pedir<T>(f: Fetch, url: string, init: RequestInit, oque: string): Promise<T> {
  const r = await f(url, { ...init, signal: AbortSignal.timeout(15_000) })
  if (!r.ok) {
    // Só o status e o código do erro: o corpo pode ecoar tokens.
    let codigo = ''
    try {
      const j = (await r.json()) as { error?: string | { status?: string } }
      codigo = typeof j.error === 'string' ? j.error : (j.error?.status ?? '')
    } catch {
      /* corpo não é JSON */
    }
    throw new ErroGoogle(`Google (${oque}): ${r.status}${codigo ? ` ${codigo}` : ''}`, r.status)
  }
  return (await r.json()) as T
}

/** Conta Google ligada, pelo id_token (JWT assinado pelo Google, recebido direto dele). */
function emailDoIdToken(idToken: string | undefined): string | null {
  if (!idToken) return null
  try {
    const corpo = idToken.split('.')[1] ?? ''
    const j = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')) as { email?: string }
    return j.email ?? null
  } catch {
    return null
  }
}

export interface EventoNovo {
  inicio: string
  fim: string
  /** Título e descrição: o convidado também vê. */
  titulo: string
  descricao: string
  fuso: string
  /** E-mail do cliente: recebe o convite do Google e entra no Meet sem pedir. */
  convidado?: string | null
  /** Só a agenda do escritório vê (extendedProperties.private), nunca o convidado. */
  privado?: Record<string, string>
}

export interface Google {
  /** Troca o código do login pelo refresh token e o e-mail da conta. */
  trocarCodigo(codigo: string): Promise<{ refreshToken: string | null; email: string | null }>
  /** Períodos ocupados na agenda dentro da janela. */
  ocupados(refreshToken: string, calendarId: string, janela: Intervalo): Promise<Intervalo[]>
  /** Cria o evento com Google Meet; devolve o id e o link da reunião. */
  criarEvento(
    refreshToken: string,
    calendarId: string,
    e: EventoNovo,
  ): Promise<{ id: string; link: string | null }>
  /** Eventos da agenda na janela (recorrentes já expandidos). */
  eventos(refreshToken: string, calendarId: string, janela: Intervalo): Promise<EventoGoogle[]>
  revogar(refreshToken: string): Promise<void>
}

export interface EventoGoogle {
  id: string
  titulo: string
  /** ISO; dia inteiro vem como data (YYYY-MM-DD). */
  inicio: string
  fim: string
  diaInteiro: boolean
  link: string | null
}

export function clienteGoogle(c: ConfigGoogle, f: Fetch = fetch): Google {
  // Token de acesso em memória (vale ~1 h), pela chave do refresh token.
  const cache = new Map<string, { token: string; ate: number }>()

  async function acesso(refreshToken: string): Promise<string> {
    const em = cache.get(refreshToken)
    if (em && em.ate > Date.now()) return em.token
    const r = await pedir<{ access_token: string; expires_in: number }>(
      f,
      TOKEN,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: c.clienteId,
          client_secret: c.segredo,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      },
      'renovar acesso',
    )
    cache.set(refreshToken, {
      token: r.access_token,
      ate: Date.now() + (r.expires_in - 120) * 1000,
    })
    if (cache.size > 50) cache.delete(cache.keys().next().value!)
    return r.access_token
  }

  const autorizado = async (refreshToken: string) => ({
    authorization: `Bearer ${await acesso(refreshToken)}`,
    'content-type': 'application/json',
  })

  return {
    async trocarCodigo(codigo) {
      const r = await pedir<{ refresh_token?: string; id_token?: string }>(
        f,
        TOKEN,
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code: codigo,
            client_id: c.clienteId,
            client_secret: c.segredo,
            redirect_uri: c.urlRetorno,
            grant_type: 'authorization_code',
          }),
        },
        'login',
      )
      return { refreshToken: r.refresh_token ?? null, email: emailDoIdToken(r.id_token) }
    },

    async ocupados(refreshToken, calendarId, janela) {
      const r = await pedir<{
        calendars: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }>
      }>(
        f,
        `${CALENDAR}/freeBusy`,
        {
          method: 'POST',
          headers: await autorizado(refreshToken),
          body: JSON.stringify({
            timeMin: janela.inicio,
            timeMax: janela.fim,
            items: [{ id: calendarId }],
          }),
        },
        'horários ocupados',
      )
      const agenda = r.calendars[calendarId]
      if (!agenda || agenda.errors?.length)
        throw new ErroGoogle('Google: agenda não encontrada', 404)
      return (agenda.busy ?? []).map((b) => ({ inicio: b.start, fim: b.end }))
    },

    async criarEvento(refreshToken, calendarId, e) {
      const r = await pedir<{ id: string; hangoutLink?: string }>(
        f,
        `${CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1&sendUpdates=${e.convidado ? 'all' : 'none'}`,
        {
          method: 'POST',
          headers: await autorizado(refreshToken),
          body: JSON.stringify({
            summary: e.titulo,
            description: e.descricao,
            start: { dateTime: e.inicio, timeZone: e.fuso },
            end: { dateTime: e.fim, timeZone: e.fuso },
            conferenceData: {
              createRequest: {
                requestId: crypto.randomUUID(),
                conferenceSolutionKey: { type: 'hangoutsMeet' },
              },
            },
            reminders: { useDefault: true },
            ...(e.convidado ? { attendees: [{ email: e.convidado }] } : {}),
            ...(e.privado ? { extendedProperties: { private: e.privado } } : {}),
          }),
        },
        'criar evento',
      )
      return { id: r.id, link: r.hangoutLink ?? null }
    },

    async eventos(refreshToken, calendarId, janela) {
      const p = new URLSearchParams({
        timeMin: janela.inicio,
        timeMax: janela.fim,
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '250',
      })
      const r = await pedir<{
        items?: {
          id: string
          status?: string
          summary?: string
          hangoutLink?: string
          start: { dateTime?: string; date?: string }
          end: { dateTime?: string; date?: string }
        }[]
      }>(
        f,
        `${CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events?${p}`,
        { headers: await autorizado(refreshToken) },
        'listar eventos',
      )
      return (r.items ?? [])
        .filter((e) => e.status !== 'cancelled')
        .map((e) => ({
          id: e.id,
          titulo: e.summary?.trim() || '(sem título)',
          inicio: e.start.dateTime ?? e.start.date ?? '',
          fim: e.end.dateTime ?? e.end.date ?? '',
          diaInteiro: !e.start.dateTime,
          link: e.hangoutLink ?? null,
        }))
    },

    async revogar(refreshToken) {
      cache.delete(refreshToken)
      const r = await f(REVOGAR, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken }),
        signal: AbortSignal.timeout(15_000),
      })
      // 400 = já revogado ou vencido: tanto faz, a ligação acaba do mesmo jeito.
      if (!r.ok && r.status !== 400) throw new ErroGoogle(`Google (revogar): ${r.status}`, r.status)
    },
  }
}
