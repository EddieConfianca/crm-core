import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { AGENDA, type Intervalo } from '@crmcore/juridico'
import { DELETE as desconectar, PATCH as atualizarAgenda } from '@/app/api/v1/agenda/[id]/route'
import { GET as conectar } from '@/app/api/v1/agenda/google/conectar/route'
import { GET as retorno } from '@/app/api/v1/agenda/google/retorno/route'
import { GET as eventosDaSemana } from '@/app/api/v1/agenda/eventos/route'
import { GET as contagemConversas } from '@/app/api/v1/atendimento/conversas/contagem/route'
import { POST as novaReuniao } from '@/app/api/v1/agenda/reunioes/route'
import { GET as listarAgendas } from '@/app/api/v1/agenda/route'
import { AgendaDaDeyzi } from '@/lib/agenda/deyzi'
import type { EventoNovo, Google } from '@/lib/agenda/google'
import { Bot } from '@/lib/bot/bot'
import { lerConfigBot } from '@/lib/bot/config'
import type { Evolution } from '@/lib/bot/evolution'
import { clienteServico } from '@/lib/api/supabase-servico'
import {
  cadastrar,
  chamar,
  integracaoDe,
  limpar,
  membroDe,
  sql,
  type Integracao,
  type Usuario,
} from './apoio'

// Google Agenda da Deyzi (E12, 16/12): oferta de horários, reunião com Meet e Configurações.

const CHAVE = 'chave-de-teste-da-agenda'
// Terça, 15/12/2026, 10h em Manaus (UTC−4).
const AGORA = new Date('2026-12-15T14:00:00Z')

class EvolutionFalsa implements Evolution {
  enviadas: { numero: string; texto: string }[] = []
  async enviarTexto(numero: string, texto: string) {
    this.enviadas.push({ numero, texto })
    return `ENVIADA-${randomUUID()}`
  }
  async baixarMidia() {
    return null
  }
}

class GoogleFalso implements Google {
  ocupadosAgora: Intervalo[] = []
  /** Ocupados devolvidos a partir da 2ª consulta (alguém marcou entre a oferta e a escolha). */
  ocupadosDepois: Intervalo[] | null = null
  consultas = 0
  criados: EventoNovo[] = []
  falharEvento = false
  async trocarCodigo() {
    return { refreshToken: 'rt', email: 'adv@gmail.com' }
  }
  async ocupados() {
    this.consultas++
    return this.consultas > 1 && this.ocupadosDepois ? this.ocupadosDepois : this.ocupadosAgora
  }
  async criarEvento(_t: string, _c: string, e: EventoNovo) {
    if (this.falharEvento) throw new Error('Google fora do ar')
    this.criados.push(e)
    return { id: 'evento-1', link: 'https://meet.google.com/abc-defg-hij' }
  }
  async eventos() {
    return []
  }
  async revogar() {}
}

let dono: Usuario
let integ: Integracao
const db = clienteServico()
const silencioso = { info: () => {}, warn: () => {}, error: () => {} }

function novoBot(google = new GoogleFalso()) {
  const evolution = new EvolutionFalsa()
  const agenda = new AgendaDaDeyzi({ db, google, chaveCifra: CHAVE, agora: () => AGORA })
  const bot = new Bot({
    db,
    evolution,
    ia: null,
    agenda,
    config: {
      ...lerConfigBot({}),
      botAtivo: true,
      instancia: integ.instancia,
      chaveCifra: CHAVE,
      esperaMs: 0,
      dominioCrm: 'crm.exemplo.com.br',
    },
    log: silencioso,
  })
  return { bot, evolution, google }
}

let seq = 0
const novoNumero = () =>
  `55969${String(Date.now()).slice(-4)}${String(seq++ % 10000).padStart(4, '0')}`

async function conversar(bot: Bot, numero: string, ...textos: string[]) {
  let conversaId = ''
  for (const t of textos) {
    const r = await bot.receber({
      event: 'messages.upsert',
      instance: integ.instancia,
      data: {
        key: { remoteJid: `${numero}@s.whatsapp.net`, fromMe: false, id: `MSG-${randomUUID()}` },
        pushName: 'Maria Souza',
        message: { conversation: t },
      },
    })
    if (r) {
      conversaId = r.conversaId
      await bot.processar(r.conversaId)
    }
  }
  return conversaId
}

async function atendimentoDe(conversaId: string) {
  const [n] = await sql<{ id: string; etapa: string }[]>`
    select n.id, e.nome as etapa
    from triagem t join negocio n on n.id = t.negocio_id join etapa e on e.id = n.etapa_id
    where t.conversa_id = ${conversaId}
  `
  const atividades = await sql<
    { tipo: string; titulo: string; concluida: boolean; descricao: string | null; data: Date }[]
  >`
    select tipo, titulo, concluida, descricao, data_vencimento as data
    from atividade where negocio_id = ${n!.id} order by criado_em
  `
  return { ...n!, atividades }
}

/** Conecta a agenda do usuário como a rota de retorno faria (função do banco, sem o Google). */
async function conectarAgendaDe(u: Usuario) {
  await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: u.id, role: 'authenticated' })}, true)`
    await tx.unsafe('set local role authenticated')
    await tx`select agenda_google_conectar('refresh-de-teste', 'adv@gmail.com', ${CHAVE})`
  })
  const [g] = await sql<{ id: string }[]>`
    select id from integracao_google_agenda where usuario_id = ${u.id}
  `
  return g!.id
}

const PLANEJAMENTO = ['quero planejar minha aposentadoria', '54', '28', 'não']

beforeAll(async () => {
  dono = await cadastrar('agenda')
  integ = await integracaoDe(dono)
  await sql`update conta set fuso_horario = 'America/Manaus' where id = ${dono.contaId}`
  await sql`update canal_whatsapp set nome_escritorio = 'Colares' where instancia = ${integ.instancia}`
  await sql`update usuario set nome = 'Dr. Antonio' where id = ${dono.id}`
  await sql`insert into servico (conta_id, nome) values (${dono.contaId}, 'Planejamento previdenciário')`
  const [p] = await sql<{ id: string }[]>`
    select id from pipeline where conta_id = ${dono.contaId} and padrao
  `
  // Limite de 9 etapas: "Proposta" (do funil genérico) vira "Reunião agendada".
  await sql`update etapa set nome = 'Reunião agendada' where pipeline_id = ${p!.id} and nome = 'Proposta'`
  await sql`
    insert into etapa (pipeline_id, nome, ordem, tipo) values
      (${p!.id}, 'Com a equipe', 100, 'aberta'),
      (${p!.id}, 'Qualificado', 101, 'aberta'),
      (${p!.id}, 'Desqualificado', 102, 'perdida')
  `
  await conectarAgendaDe(dono)
})

afterAll(limpar)

describe('Deyzi oferece horários e marca a reunião', () => {
  it('desfecho "marcar reunião": frase chamativa e 3 horários com o nome do advogado', async () => {
    const { bot, evolution } = novoBot()
    await conversar(bot, novoNumero(), ...PLANEJAMENTO)
    const textos = evolution.enviadas.map((e) => e.texto)
    expect(textos).toContain(AGENDA.chamativa.planejamento)
    expect(textos).toContain(AGENDA.oferta('Dr. Antonio'))
    expect(textos.at(-1)).toBe(
      '1 - terça, 15/12, às 14h\n2 - quarta, 16/12, às 9h\n3 - quinta, 17/12, às 9h\n4 - nenhum desses horários serve',
    )
    expect(textos.join(' ')).not.toContain('Qual o melhor dia e horário')
  })

  it('escolheu: evento com Meet, confirmação com o link, reunião no CRM e tarefa concluída', async () => {
    const { bot, evolution, google } = novoBot()
    const conversaId = await conversar(
      bot,
      novoNumero(),
      ...PLANEJAMENTO,
      '2',
      'Maria.Souza@gmail.com',
    )
    expect(google.criados).toHaveLength(1)
    expect(google.criados[0]).toMatchObject({
      inicio: '2026-12-16T13:00:00.000Z',
      fuso: 'America/Manaus',
      titulo: 'Reunião: Maria Souza e Colares',
      convidado: 'maria.souza@gmail.com',
      privado: { crmConversaId: conversaId },
    })
    // O convidado vê título e descrição: nada do caso e nada interno.
    const visivel = `${google.criados[0]!.titulo} ${google.criados[0]!.descricao}`
    expect(visivel).not.toMatch(/planejamento|aposentadoria|BPC|maternidade|crm\./i)

    const textos = evolution.enviadas.map((e) => e.texto)
    expect(textos).toContain(AGENDA.pedirEmail[0])
    expect(textos.slice(-4)).toEqual(
      AGENDA.confirmada('quarta, 16/12, às 9h', 'https://meet.google.com/abc-defg-hij', true),
    )

    const [doContato] = await sql<{ email: string | null }[]>`
      select c.email from triagem t join contato c on c.id = t.contato_id
      where t.conversa_id = ${conversaId}
    `
    expect(doContato!.email).toBe('maria.souza@gmail.com')

    const a = await atendimentoDe(conversaId)
    expect(a.etapa).toBe('Reunião agendada')
    // A lista de Conversas só diz "reunião marcada" com reunião de verdade.
    const [resumo] = await sql<{ reuniao_em: Date | null }[]>`
      select reuniao_em from conversa_resumo where id = ${conversaId}
    `
    expect(resumo!.reuniao_em?.toISOString()).toBe('2026-12-16T13:00:00.000Z')
    const reuniao = a.atividades.find((x) => x.tipo === 'reuniao')
    expect(reuniao).toMatchObject({
      titulo: 'Reunião online: quarta, 16/12, às 9h',
      concluida: false,
    })
    expect(reuniao!.descricao).toContain('https://meet.google.com/abc-defg-hij')
    expect(reuniao!.data.toISOString()).toBe('2026-12-16T13:00:00.000Z')
    const contato = a.atividades.find((x) => x.titulo.startsWith('Entrar em contato'))
    expect(contato?.concluida).toBe(true)
  })

  it('nenhum horário serve: tarefa para a equipe combinar', async () => {
    const { bot, evolution, google } = novoBot()
    const conversaId = await conversar(bot, novoNumero(), ...PLANEJAMENTO, '4')
    expect(google.criados).toHaveLength(0)
    expect(evolution.enviadas.at(-1)?.texto).toBe(AGENDA.semHorario[0])
    const a = await atendimentoDe(conversaId)
    expect(a.etapa).toBe('Qualificado')
    expect(a.atividades.map((x) => x.titulo)).toContain('Combinar horário de reunião')
    // Qualificado sem reunião: nada de "reunião marcada" na lista.
    const [resumo] = await sql<{ reuniao_em: Date | null; triagem_desfecho: string }[]>`
      select reuniao_em, triagem_desfecho from conversa_resumo where id = ${conversaId}
    `
    expect(resumo).toMatchObject({ reuniao_em: null, triagem_desfecho: 'reuniao' })

    const c = await chamar(contagemConversas, { token: dono.token })
    expect(c.status).toBe(200)
    expect(c.body.aguardando).toMatchObject({ instagram: 0, facebook: 0 })
    expect(typeof c.body.aguardando.whatsapp).toBe('number')
  })

  it('horário ocupado no meio do caminho: oferece os livres de novo', async () => {
    const google = new GoogleFalso()
    google.ocupadosDepois = [{ inicio: '2026-12-15T18:00:00Z', fim: '2026-12-15T19:00:00Z' }]
    const { bot, evolution } = novoBot(google)
    await conversar(bot, novoNumero(), ...PLANEJAMENTO, '1', 'não tenho')
    expect(google.criados).toHaveLength(0)
    const textos = evolution.enviadas.map((e) => e.texto)
    expect(textos).toContain(AGENDA.ocupado[0])
    expect(textos.at(-1)).toContain('1 - ')
    expect(textos.at(-1)).not.toContain('terça, 15/12, às 14h\n')
  })

  it('Google falha ao criar o evento: a equipe combina (tarefa) e a conversa segue', async () => {
    const google = new GoogleFalso()
    google.falharEvento = true
    const { bot, evolution } = novoBot(google)
    const conversaId = await conversar(bot, novoNumero(), ...PLANEJAMENTO, '1', 'não tenho')
    expect(evolution.enviadas.at(-1)?.texto).toBe(AGENDA.semHorario[0])
    const a = await atendimentoDe(conversaId)
    expect(a.atividades.map((x) => x.titulo)).toContain('Combinar horário de reunião')
  })

  it('agenda cheia: desfecho como antes, sem oferta', async () => {
    const google = new GoogleFalso()
    google.ocupadosAgora = [{ inicio: '2026-12-01T00:00:00Z', fim: '2027-02-01T00:00:00Z' }]
    const { bot, evolution } = novoBot(google)
    await conversar(bot, novoNumero(), ...PLANEJAMENTO)
    expect(evolution.enviadas.at(-1)?.texto).toContain('Qual o melhor dia e horário pra você?')
  })
})

/** Troca só as chamadas ao Google; o resto (Supabase) segue para a rede de verdade. */
function fingirGoogle(resposta: () => Response) {
  const real = globalThis.fetch
  const chamadas: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada instanceof Request ? entrada.url : entrada)
      if (/googleapis\.com|accounts\.google\.com/.test(url)) {
        chamadas.push(url)
        return resposta()
      }
      return real(entrada, init)
    }),
  )
  return chamadas
}

describe('Configurações > Agenda (API)', () => {
  const ambiente = { ...process.env }
  afterEach(() => {
    process.env = { ...ambiente }
    vi.unstubAllGlobals()
  })

  it('lista a agenda da Deyzi com os horários padrão; membro não vê a do dono', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id'
    process.env.GOOGLE_CLIENT_SECRET = 'segredo'
    process.env.DOMINIO_CRM = 'crm.exemplo.com.br'
    process.env.DADOS_SENSIVEIS_CHAVE = CHAVE
    const r = await chamar(listarAgendas, { token: dono.token })
    expect(r.status).toBe(200)
    expect(r.body.configurado).toBe(true)
    expect(r.body.data).toHaveLength(1)
    expect(r.body.data[0]).toMatchObject({ nome: 'Dr. Antonio', daDeyzi: true, minha: true })
    expect(r.body.data[0].horarios.duracaoMin).toBe(30)
    expect(JSON.stringify(r.body)).not.toContain('refresh')

    const membro = await membroDe(dono, 'agenda-membro')
    const m = await chamar(listarAgendas, { token: membro.token })
    expect(m.body.data).toHaveLength(0)
  })

  it('horários: valida, salva e a Deyzi passa a usar; membro não escolhe a agenda da Deyzi', async () => {
    const [g] = await sql<{ id: string }[]>`
      select id from integracao_google_agenda where usuario_id = ${dono.id}
    `
    const invalido = await chamar(atualizarAgenda, {
      token: dono.token,
      method: 'PATCH',
      params: { id: g!.id },
      body: {
        horarios: {
          dias: [1],
          faixas: [{ inicio: '12:00', fim: '09:00' }],
          duracaoMin: 30,
          antecedenciaMin: 0,
          diasUteis: 5,
          quantos: 3,
        },
      },
    })
    expect(invalido.status).toBe(400)
    expect(invalido.body.error.code).toBe('VALIDACAO')

    const ok = await chamar(atualizarAgenda, {
      token: dono.token,
      method: 'PATCH',
      params: { id: g!.id },
      body: {
        horarios: {
          dias: [3],
          faixas: [{ inicio: '15:00', fim: '16:00' }],
          duracaoMin: 60,
          antecedenciaMin: 0,
          diasUteis: 2,
          quantos: 2,
        },
      },
    })
    expect(ok.status).toBe(204)
    const { bot, evolution } = novoBot()
    await conversar(bot, novoNumero(), ...PLANEJAMENTO)
    expect(evolution.enviadas.at(-1)?.texto).toBe(
      '1 - quarta, 16/12, às 15h\n2 - quarta, 23/12, às 15h\n3 - nenhum desses horários serve',
    )
    await sql`update integracao_google_agenda set horarios_bot = null where id = ${g!.id}`

    const membro = await membroDe(dono, 'agenda-membro-2')
    const r = await chamar(atualizarAgenda, {
      token: membro.token,
      method: 'PATCH',
      params: { id: g!.id },
      body: { daDeyzi: true },
    })
    expect(r.status).toBe(403)
  })

  it('conectar sem o Google configurado volta para Configurações com o aviso', async () => {
    delete process.env.GOOGLE_CLIENT_ID
    const r = await conectar(
      new Request('http://localhost/api/v1/agenda/google/conectar', {
        headers: { authorization: `Bearer ${dono.token}` },
      }),
      { params: Promise.resolve({}) },
    )
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('/configuracoes?secao=agenda&agenda=sem-configuracao')
  })

  it('retorno do Google: confere o state do cookie, guarda o token cifrado', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id'
    process.env.GOOGLE_CLIENT_SECRET = 'segredo'
    process.env.DOMINIO_CRM = 'crm.exemplo.com.br'
    process.env.DADOS_SENSIVEIS_CHAVE = CHAVE
    const membro = await membroDe(dono, 'agenda-oauth')

    const ida = await conectar(
      new Request('http://localhost/api/v1/agenda/google/conectar', {
        headers: { authorization: `Bearer ${membro.token}` },
      }),
      { params: Promise.resolve({}) },
    )
    expect(ida.status).toBe(302)
    const destino = new URL(ida.headers.get('location')!)
    expect(destino.hostname).toBe('accounts.google.com')
    expect(destino.searchParams.get('redirect_uri')).toBe(
      'https://crm.exemplo.com.br/api/v1/agenda/google/retorno',
    )
    const state = destino.searchParams.get('state')!
    expect(ida.headers.get('set-cookie')).toContain(`crm_google_estado=${state}`)

    const idToken = `x.${Buffer.from(JSON.stringify({ email: 'membro@gmail.com' })).toString('base64url')}.y`
    fingirGoogle(() => Response.json({ refresh_token: 'rt-do-membro', id_token: idToken }))

    const volta = (estadoCookie: string) =>
      retorno(
        new Request(
          `http://localhost/api/v1/agenda/google/retorno?code=abc&state=${encodeURIComponent(state)}`,
          {
            headers: {
              authorization: `Bearer ${membro.token}`,
              cookie: `crm_google_estado=${estadoCookie}`,
            },
          },
        ),
        { params: Promise.resolve({}) },
      )

    const errado = await volta('outro')
    expect(errado.headers.get('location')).toBe('/configuracoes?secao=agenda&agenda=expirado')

    const certo = await volta(state)
    expect(certo.headers.get('location')).toBe('/configuracoes?secao=agenda&agenda=conectada')
    const [g] = await sql<
      { id: string; email: string; refresh_token_criptografado: string; usada_pelo_bot: boolean }[]
    >`
      select id, email, refresh_token_criptografado, usada_pelo_bot from integracao_google_agenda
      where usuario_id = ${membro.id}
    `
    expect(g).toMatchObject({ email: 'membro@gmail.com', usada_pelo_bot: false })
    expect(g!.refresh_token_criptografado).not.toContain('rt-do-membro')

    // Desconectar: só o dono da agenda; revoga no Google.
    vi.unstubAllGlobals()
    const revogacoes = fingirGoogle(() => new Response(null, { status: 200 }))
    const doDono = await chamar(desconectar, {
      token: dono.token,
      method: 'DELETE',
      params: { id: g!.id },
    })
    expect(doDono.status).toBe(404)
    const doMembro = await chamar(desconectar, {
      token: membro.token,
      method: 'DELETE',
      params: { id: g!.id },
    })
    expect(doMembro.status).toBe(204)
    expect(revogacoes).toEqual(['https://oauth2.googleapis.com/revoke'])
  })
})

describe('Aba Agenda (API)', () => {
  const ambiente = { ...process.env }
  afterEach(() => {
    process.env = { ...ambiente }
    vi.unstubAllGlobals()
  })
  const semana = { de: '2026-12-14T04:00:00Z', ate: '2026-12-21T04:00:00Z' }

  it('nova reunião sem Google: atividade "reunião"; com Google sem agenda conectada: erro claro', async () => {
    const membro = await membroDe(dono, 'agenda-equipe')
    const ok = await chamar(novaReuniao, {
      token: membro.token,
      body: { titulo: 'Reunião com a Ana', inicio: '2026-12-17T19:00:00Z', duracaoMin: 30 },
    })
    expect(ok.status).toBe(201)
    expect(ok.body).toMatchObject({ titulo: 'Reunião com a Ana', concluida: false })

    const semGoogle = await chamar(novaReuniao, {
      token: membro.token,
      body: { titulo: 'X', inicio: '2026-12-17T19:00:00Z', duracaoMin: 30, google: true },
    })
    expect(semGoogle.status).toBe(422)

    const r = await chamar(eventosDaSemana, { token: membro.token, query: semana })
    expect(r.status).toBe(200)
    expect(r.body.googleConectado).toBe(false)
    expect(r.body.reunioes.map((x: { titulo: string }) => x.titulo)).toContain('Reunião com a Ana')
  })

  it('com a agenda conectada: eventos do Google na semana, sem repetir a reunião do CRM; cria com Meet', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id'
    process.env.GOOGLE_CLIENT_SECRET = 'segredo'
    process.env.DOMINIO_CRM = 'crm.exemplo.com.br'
    process.env.DADOS_SENSIVEIS_CHAVE = CHAVE
    const chamadas = fingirGoogle(() =>
      Response.json({
        access_token: 'at',
        expires_in: 3600,
        id: 'ev-novo',
        hangoutLink: 'https://meet.google.com/novo-link-xyz',
        items: [
          {
            id: 'g1',
            summary: 'Audiência',
            start: { dateTime: '2026-12-16T14:00:00Z' },
            end: { dateTime: '2026-12-16T15:00:00Z' },
          },
          {
            id: 'g2',
            summary: 'Reunião com Maria Souza (marcada pela Deyzi)',
            hangoutLink: 'https://meet.google.com/abc-defg-hij',
            start: { dateTime: '2026-12-16T13:00:00Z' },
            end: { dateTime: '2026-12-16T13:30:00Z' },
          },
        ],
      }),
    )
    const r = await chamar(eventosDaSemana, { token: dono.token, query: semana })
    expect(r.status).toBe(200)
    expect(r.body.googleConectado).toBe(true)
    // g2 é a reunião que a Deyzi marcou (mesmo link do Meet): aparece só como reunião do CRM.
    expect(r.body.google.map((e: { id: string }) => e.id)).toEqual(['g1'])
    expect(chamadas.some((u) => u.includes('/events?'))).toBe(true)

    const nova = await chamar(novaReuniao, {
      token: dono.token,
      body: {
        titulo: 'Reunião interna',
        inicio: '2026-12-18T15:00:00Z',
        duracaoMin: 45,
        google: true,
      },
    })
    expect(nova.status).toBe(201)
    expect(nova.body.descricao).toBe('Google Meet: https://meet.google.com/novo-link-xyz')
  })

  it('período inválido ou longo demais: 400', async () => {
    const r = await chamar(eventosDaSemana, {
      token: dono.token,
      query: { de: '2026-12-01T00:00:00Z', ate: '2027-06-01T00:00:00Z' },
    })
    expect(r.status).toBe(400)
  })
})
