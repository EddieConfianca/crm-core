import { randomBytes, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { AGENDA_PADRAO, validarConfigAgenda, type ConfigAgenda } from '@crmcore/juridico'
import { clienteGoogle, googleConfigurado, lerConfigGoogle, urlDeLogin } from '../../agenda/google'
import { ApiError } from '../erros'
import { checar, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import { opcoesCookie } from '../supabase'
import { idDaRota, lerCorpo, z } from '../validacao'

// Google Agenda (E12, 16/12). Cada usuário conecta a própria agenda pelo login do Google;
// o admin escolhe qual a Deyzi usa e os horários que ela oferece. O token fica cifrado no
// banco (agenda_google_conectar) e nunca volta para o navegador.

const COOKIE = 'crm_google_estado'
const CAMINHO_COOKIE = '/api/v1/agenda/google'
const TELA = '/configuracoes?secao=agenda'

const chaveCifra = () => process.env.DADOS_SENSIVEIS_CHAVE ?? ''

/** Volta para Configurações com o resultado (o navegador está numa navegação, não num fetch). */
function voltar(resultado: string, req?: Request): NextResponse {
  const res = new NextResponse(null, {
    status: 302,
    headers: { location: `${TELA}&agenda=${resultado}` },
  })
  if (req) res.cookies.set(COOKIE, '', { ...opcoesCookie(req), path: CAMINHO_COOKIE, maxAge: 0 })
  return res
}

/** GET /agenda/google/conectar: abre o login do Google para o usuário logado. */
export const conectar = rota(async ({ req }) => {
  const config = lerConfigGoogle()
  if (!googleConfigurado(config)) return voltar('sem-configuracao')
  if (!chaveCifra()) return voltar('sem-chave')
  const estado = randomBytes(24).toString('base64url')
  const res = new NextResponse(null, {
    status: 302,
    headers: { location: urlDeLogin(config, estado) },
  })
  res.cookies.set(COOKIE, estado, { ...opcoesCookie(req), path: CAMINHO_COOKIE, maxAge: 600 })
  return res
})

function mesmoEstado(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function lerCookie(req: Request, nome: string): string | null {
  for (const parte of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=')
    if (k === nome) return decodeURIComponent(v.join('='))
  }
  return null
}

/** GET /agenda/google/retorno: o Google volta aqui com o código do login. */
export const retorno = rota(async ({ req, ctx }) => {
  const url = new URL(req.url)
  if (url.searchParams.get('error')) return voltar('cancelado', req)
  if (!mesmoEstado(url.searchParams.get('state'), lerCookie(req, COOKIE))) {
    return voltar('expirado', req)
  }
  const codigo = url.searchParams.get('code')
  if (!codigo) return voltar('erro', req)
  try {
    const google = clienteGoogle(lerConfigGoogle())
    const r = await google.trocarCodigo(codigo)
    if (!r.refreshToken) return voltar('sem-permissao-continua', req)
    checar(
      await ctx.supabase.rpc('agenda_google_conectar', {
        p_refresh_token: r.refreshToken,
        p_email: r.email,
        p_chave_cifra: chaveCifra(),
      }),
    )
    return voltar('conectada', req)
  } catch (e) {
    console.error(`[agenda] falha ao conectar o Google: ${(e as Error).message}`)
    return voltar('erro', req)
  }
})

const COLUNAS =
  'id, usuario_id, email, usada_pelo_bot, horarios_bot, criado_em, usuario:usuario_id(nome)'

interface Linha {
  id: string
  usuario_id: string
  email: string | null
  usada_pelo_bot: boolean
  horarios_bot: Partial<ConfigAgenda> | null
  criado_em: string
  usuario: { nome: string } | null
}

/** GET /agenda: agendas conectadas que o usuário pode ver (a dele; admin vê todas). */
export const listar = rota(async ({ ctx }) => {
  const linhas = checar(
    await ctx.supabase.from('integracao_google_agenda').select(COLUNAS).order('criado_em'),
  ) as unknown as Linha[]
  return json({
    configurado: googleConfigurado(lerConfigGoogle()) && Boolean(chaveCifra()),
    padrao: AGENDA_PADRAO,
    data: linhas.map((l) => ({
      id: l.id,
      usuarioId: l.usuario_id,
      nome: l.usuario?.nome ?? '',
      email: l.email,
      daDeyzi: l.usada_pelo_bot,
      horarios: { ...AGENDA_PADRAO, ...(l.horarios_bot ?? {}) },
      minha: l.usuario_id === ctx.usuario.id,
    })),
  })
})

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato 09:00.')

const horariosSchema = z.strictObject({
  dias: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  faixas: z
    .array(z.strictObject({ inicio: hora, fim: hora }))
    .min(1)
    .max(4),
  duracaoMin: z.number().int().min(10).max(240),
  antecedenciaMin: z.number().int().min(0).max(10_080),
  diasUteis: z.number().int().min(1).max(30),
  quantos: z.number().int().min(1).max(9),
})

const atualizarSchema = z.strictObject({
  daDeyzi: z.literal(true).optional(),
  horarios: horariosSchema.nullable().optional(),
})

/** PATCH /agenda/:id: escolher a agenda da Deyzi (admin) e os horários (admin ou o dono). */
export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, 'Agenda')
  const b = await lerCorpo(req, atualizarSchema)
  if (b.daDeyzi === undefined && b.horarios === undefined) {
    throw new ApiError('VALIDACAO', 'Nada para alterar.')
  }
  if (b.horarios) {
    try {
      validarConfigAgenda(b.horarios)
    } catch (e) {
      throw new ApiError('VALIDACAO', (e as Error).message, [
        { field: 'horarios', message: (e as Error).message },
      ])
    }
  }
  if (b.daDeyzi) checar(await ctx.supabase.rpc('agenda_definir_do_bot', { p_integracao_id: id }))
  if (b.horarios !== undefined) {
    checar(
      await ctx.supabase.rpc('agenda_definir_horarios', {
        p_integracao_id: id,
        p_horarios: b.horarios,
      }),
    )
  }
  return semConteudo()
})

/** DELETE /agenda/:id: desconecta a própria agenda e revoga o acesso no Google. */
export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, 'Agenda')
  const token = checar(
    await ctx.supabase.rpc('agenda_google_desconectar', {
      p_integracao_id: id,
      p_chave_cifra: chaveCifra(),
    }),
  ) as string | null
  const config = lerConfigGoogle()
  if (token && googleConfigurado(config)) {
    try {
      await clienteGoogle(config).revogar(token)
    } catch (e) {
      console.warn(`[agenda] acesso não revogado no Google: ${(e as Error).message}`)
    }
  }
  return semConteudo()
})
