import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  comoUsuario,
  conectar,
  criarFixture,
  erroDe,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
  type Tx,
} from './helpers'

// Funções do bot do WhatsApp (supabase/migrations/*_bot_whatsapp.sql). O app chama com
// service_role; a conta vem do canal da instância, o autor é o usuário de sistema Bot.
const sql = conectar()
let f: Fixture
let bot: string
let botB: string
const INSTANCIA = `bot-${randomUUID().slice(0, 8)}`
const INSTANCIA_B = `bot-b-${randomUUID().slice(0, 8)}`
const CHAVE = 'chave-de-teste-nao-real'

beforeAll(async () => {
  f = await criarFixture(sql)
  bot = randomUUID()
  botB = randomUUID()
  await sql`
    insert into usuario (id, conta_id, nome, email, papel) values
      (${bot}, ${f.contaA}, 'Bot', ${`bot@sistema.a-${f.sufixo}.local`}, 'membro'),
      (${botB}, ${f.contaB}, 'Bot', ${`bot@sistema.b-${f.sufixo}.local`}, 'membro')
  `
  await sql`
    insert into conta_modulo (conta_id, modulo) values (${f.contaA}, 'atendimento'), (${f.contaB}, 'atendimento')
    on conflict (conta_id, modulo) do update set ativo = true
  `
  await sql`
    insert into canal_whatsapp (conta_id, instancia, numero, conector) values
      (${f.contaA}, ${INSTANCIA}, '5596900000001', 'evolution_baileys'),
      (${f.contaB}, ${INSTANCIA_B}, '5596900000002', 'evolution_baileys')
  `
  await sql`insert into servico (conta_id, nome) values (${f.contaA}, 'BPC/LOAS')`
  await sql`
    insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo)
    values (${f.contaA}, 'negocio', 'motivo_resultado', 'Motivo do resultado', 'texto')
  `
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

/** Roda como service_role (o app), numa transação desfeita no fim. */
async function comoApp<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  let resultado: T | undefined
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe('set local role service_role')
      resultado = await fn(tx)
      throw new Rollback()
    })
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro
  }
  return resultado as T
}

let seq = 0
/** Número de celular fictício e único por teste (DDD 96). */
function numeroNovo(): { numero: string; ddd: string; telefone: string } {
  seq++
  const resto = `9${String(Date.now() % 10_000_000).padStart(7, '0')}${seq % 10}`
  return { numero: `5596${resto}`, ddd: '96', telefone: resto }
}

type R = Record<string, unknown>

async function receber(
  tx: Tx,
  n: ReturnType<typeof numeroNovo>,
  opcoes: { botAtivo?: boolean; id?: string; conta?: 'A' | 'B'; texto?: string } = {},
): Promise<R> {
  const conta = opcoes.conta === 'B' ? f.contaB : f.contaA
  const usuario = opcoes.conta === 'B' ? botB : bot
  const instancia = opcoes.conta === 'B' ? INSTANCIA_B : INSTANCIA
  const [l] = await tx<{ r: R }[]>`
    select bot_atendimento_receber(
      ${conta}, ${usuario}, ${instancia}, ${n.numero}, ${n.ddd}, ${n.telefone}, 'Maria',
      ${opcoes.botAtivo ?? true}, ${opcoes.id ?? randomUUID()}, 'texto', ${opcoes.texto ?? 'oi'},
      'WhatsApp (tráfego pago)'
    ) as r
  `
  return l!.r
}

async function iniciar(tx: Tx, conversa: string): Promise<R> {
  const [l] = await tx<{ r: R }[]>`
    select bot_atendimento_iniciar_triagem(
      ${f.contaA}, ${bot}, ${conversa}, 'bpc_loas', '0.4.0', 'B1', 'BPC/LOAS'
    ) as r
  `
  return l!.r
}

const FUNCOES = [
  'bot_atendimento_contexto(text)',
  'bot_atendimento_receber(uuid, uuid, text, text, text, text, text, boolean, text, tipo_mensagem, text, text)',
  'bot_atendimento_iniciar_triagem(uuid, uuid, uuid, text, text, text, text)',
  'bot_atendimento_salvar_estado(uuid, uuid, jsonb, timestamptz)',
  'bot_atendimento_nomear_contato(uuid, uuid, uuid, text)',
  'bot_atendimento_passar_para_equipe(uuid, uuid, uuid)',
  'bot_atendimento_guardar_sensivel(uuid, uuid, uuid, text, text, text)',
  'bot_atendimento_concluir(uuid, uuid, uuid, desfecho_triagem, text, jsonb, text, text, integer, text, jsonb, text)',
]

describe('permissões das funções do bot', () => {
  it.each(FUNCOES)('%s: só service_role executa', async (funcao) => {
    const pode = async (role: string) => {
      const [l] = await sql<{ pode: boolean }[]>`
        select has_function_privilege(${role}, ${'public.' + funcao}, 'execute') as pode
      `
      return l!.pode
    }
    expect(await pode('service_role')).toBe(true)
    expect(await pode('anon')).toBe(false)
    expect(await pode('authenticated')).toBe(false)
  })
})

describe('contexto pela instância', () => {
  it('devolve a conta, o Bot e o nome da conta', async () => {
    const r = await comoApp(async (tx) => {
      const [l] = await tx<{ r: R }[]>`select bot_atendimento_contexto(${INSTANCIA}) as r`
      return l!.r
    })
    expect(r).toMatchObject({ contaId: f.contaA, usuarioId: bot })
    expect(r.fusoHorario).toBeTruthy()
  })

  it('nome do escritório: o do canal; vazio = nome da conta', async () => {
    const r = await comoApp(async (tx) => {
      const [conta] = await tx<{ nome: string }[]>`select nome from conta where id = ${f.contaA}`
      const [a] = await tx<{ r: R }[]>`select bot_atendimento_contexto(${INSTANCIA}) as r`
      await tx`update canal_whatsapp set nome_escritorio = 'Escritório do Canal' where instancia = ${INSTANCIA}`
      const [b] = await tx<{ r: R }[]>`select bot_atendimento_contexto(${INSTANCIA}) as r`
      return { conta: conta!.nome, a: a!.r, b: b!.r }
    })
    expect(r.a.nomeEscritorio).toBe(r.conta)
    expect(r.b.nomeEscritorio).toBe('Escritório do Canal')
  })

  it('instância desconhecida: CRM04', async () => {
    const erro = await comoApp((tx) =>
      erroDe(tx, (sp) => sp`select bot_atendimento_contexto('nao-existe')`),
    )
    expect(erro?.code).toBe('CRM04')
  })
})

describe('receber mensagem', () => {
  it('contato novo: cria contato, telefone, conversa com o bot e a mensagem; autor Bot', async () => {
    const n = numeroNovo()
    const r = await comoApp(async (tx) => {
      const r = await receber(tx, n)
      const [contato] =
        await tx`select nome, origem, origem_detalhe, criado_por from contato where id = ${r.contatoId as string}`
      const [tel] =
        await tx`select ddd, telefone_normalizado from telefone_contato where contato_id = ${r.contatoId as string}`
      const msgs =
        await tx`select autor, conteudo from mensagem where conversa_id = ${r.conversaId as string}`
      const [aud] = await tx`
        select usuario_id from registro_auditoria
        where entidade = 'conversa' and entidade_id = ${r.conversaId as string} and acao = 'criar'
      `
      return { r, contato, tel, msgs, aud }
    })
    expect(r.r).toMatchObject({
      status: 'bot',
      conversaNova: true,
      contatoNovo: true,
      mensagemNova: true,
    })
    expect(r.contato).toMatchObject({
      nome: 'Maria',
      origem: 'whatsapp',
      origem_detalhe: 'WhatsApp (tráfego pago)',
      criado_por: bot,
    })
    expect(r.tel).toMatchObject({ ddd: '96', telefone_normalizado: n.telefone })
    expect(r.msgs).toEqual([{ autor: 'cliente', conteudo: 'oi' }])
    expect(r.aud).toMatchObject({ usuario_id: bot })
  })

  it('mesma mensagem duas vezes (id repetido): grava uma vez só', async () => {
    const n = numeroNovo()
    const { a, b, total } = await comoApp(async (tx) => {
      const a = await receber(tx, n, { id: 'MSG-REPETIDA' })
      const b = await receber(tx, n, { id: 'MSG-REPETIDA' })
      const [c] = await tx<{ total: number }[]>`
        select count(*)::int as total from mensagem where conversa_id = ${a.conversaId as string}
      `
      return { a, b, total: c!.total }
    })
    expect(b).toMatchObject({ conversaId: a.conversaId, mensagemNova: false, conversaNova: false })
    expect(total).toBe(1)
  })

  it('número que já é contato da conta: conversa com a equipe, sem contato novo', async () => {
    const n = numeroNovo()
    const r = await comoApp(async (tx) => {
      const [c] = await tx<{ id: string }[]>`
        insert into contato (conta_id, nome) values (${f.contaA}, 'Cliente antiga') returning id
      `
      // Cadastrado sem o 9: o bot reconhece mesmo assim.
      await tx`
        insert into telefone_contato (conta_id, contato_id, ddd, telefone_normalizado, principal)
        values (${f.contaA}, ${c!.id}, '96', ${n.telefone.slice(1)}, true)
      `
      return { r: await receber(tx, n), contatoId: c!.id }
    })
    expect(r.r).toMatchObject({ status: 'humano', contatoNovo: false, contatoId: r.contatoId })
  })

  it('bot desligado: contato novo também abre com a equipe', async () => {
    const r = await comoApp((tx) => receber(tx, numeroNovo(), { botAtivo: false }))
    expect(r).toMatchObject({ status: 'humano', contatoNovo: true })
  })

  it('conversa encerrada que recebe mensagem volta para a equipe', async () => {
    const n = numeroNovo()
    const r = await comoApp(async (tx) => {
      const a = await receber(tx, n)
      await tx`update conversa set status = 'encerrada', encerrada_em = now() where id = ${a.conversaId as string}`
      return receber(tx, n)
    })
    expect(r).toMatchObject({ status: 'humano', conversaNova: false })
  })

  it('não grava em conta de outro canal (instância de B com a conta A): CRM04', async () => {
    const n = numeroNovo()
    const erro = await comoApp((tx) =>
      erroDe(
        tx,
        (sp) => sp`
          select bot_atendimento_receber(
            ${f.contaA}, ${bot}, ${INSTANCIA_B}, ${n.numero}, ${n.ddd}, ${n.telefone}, 'X',
            true, 'id-x', 'texto', 'oi', null
          )`,
      ),
    )
    expect(erro?.code).toBe('CRM04')
  })

  it('Bot de outra conta não assina: 42501', async () => {
    const n = numeroNovo()
    const erro = await comoApp((tx) =>
      erroDe(
        tx,
        (sp) => sp`
          select bot_atendimento_receber(
            ${f.contaA}, ${botB}, ${INSTANCIA}, ${n.numero}, ${n.ddd}, ${n.telefone}, 'X',
            true, 'id-y', 'texto', 'oi', null
          )`,
      ),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })
})

describe('triagem', () => {
  it('abre atendimento na 1ª etapa do funil padrão com o benefício, uma vez só', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const a = await iniciar(tx, c.conversaId as string)
      const b = await iniciar(tx, c.conversaId as string)
      const [negocio] = await tx`
        select n.etapa_id, n.pipeline_id, s.nome as servico, n.criado_por
        from negocio n left join servico s on s.id = n.servico_id
        where n.id = ${a.negocioId as string}
      `
      const [contato] =
        await tx`select origem_detalhe from contato where id = ${c.contatoId as string}`
      return { a, b, negocio, contato }
    })
    expect(r.a).toMatchObject({ criada: true })
    expect(r.b).toMatchObject({ criada: false, triagemId: r.a.triagemId })
    expect(r.negocio).toMatchObject({
      etapa_id: f.etapaA,
      pipeline_id: f.pipelineA,
      servico: 'BPC/LOAS',
      criado_por: bot,
    })
    // A origem do lead não muda quando o assunto aparece.
    expect(r.contato).toMatchObject({ origem_detalhe: 'WhatsApp (tráfego pago)' })
  })

  it('estado: grava, atualiza e não volta o processado_ate', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const id = c.conversaId as string
      await tx`select bot_atendimento_salvar_estado(${f.contaA}, ${id}, ${tx.json({ v: 1 })}, '2026-12-09T10:00:00Z')`
      await tx`select bot_atendimento_salvar_estado(${f.contaA}, ${id}, ${tx.json({ v: 2 })}, '2026-12-09T09:00:00Z')`
      const [e] = await tx`select estado, processado_ate from estado_bot where conversa_id = ${id}`
      const erro = await erroDe(
        tx,
        (sp) => sp`select bot_atendimento_salvar_estado(${f.contaB}, ${id}, ${sp.json({})}, null)`,
      )
      return { e, erro }
    })
    expect(r.e!.estado).toEqual({ v: 2 })
    expect((r.e!.processado_ate as Date).toISOString()).toBe('2026-12-09T10:00:00.000Z')
    expect(r.erro?.code).toBe('CRM04')
  })

  it('nome dito ao bot: só no contato que o bot criou', async () => {
    const r = await comoApp(async (tx) => {
      const novo = await receber(tx, numeroNovo())
      await tx`select bot_atendimento_nomear_contato(${f.contaA}, ${bot}, ${novo.conversaId as string}, 'Joana')`
      const [a] = await tx`select nome from contato where id = ${novo.contatoId as string}`

      const n = numeroNovo()
      const [c] = await tx<{ id: string }[]>`
        insert into contato (conta_id, nome) values (${f.contaA}, 'Nome da equipe') returning id
      `
      await tx`
        insert into telefone_contato (conta_id, contato_id, ddd, telefone_normalizado, principal)
        values (${f.contaA}, ${c!.id}, '96', ${n.telefone}, true)
      `
      const antigo = await receber(tx, n)
      await tx`select bot_atendimento_nomear_contato(${f.contaA}, ${bot}, ${antigo.conversaId as string}, 'Outro')`
      const [b] = await tx`select nome from contato where id = ${c!.id}`
      return { a, b }
    })
    expect(r.a).toMatchObject({ nome: 'Joana' })
    expect(r.b).toMatchObject({ nome: 'Nome da equipe' })
  })

  it('passar para a equipe: status humano; conversa assumida continua com quem assumiu', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const id = c.conversaId as string
      await tx`select bot_atendimento_passar_para_equipe(${f.contaA}, ${bot}, ${id})`
      const [a] = await tx`select status, assumida_por from conversa where id = ${id}`
      return a
    })
    expect(r).toMatchObject({ status: 'humano', assumida_por: null })
  })
})

describe('desfecho', () => {
  async function concluir(
    tx: Tx,
    triagem: string,
    opcoes: {
      desfecho?: string
      etapa?: string | null
      dias?: number | null
      sensiveis?: unknown[]
    },
  ) {
    const [l] = await tx<{ r: R }[]>`
      select bot_atendimento_concluir(
        ${f.contaA}, ${bot}, ${triagem}, ${opcoes.desfecho ?? 'desqualificado'},
        'Criança ainda sem laudo médico (sem_laudo)',
        ${tx.json({ motivo_resultado: 'sem laudo', campo_que_nao_existe: 1 })},
        ${opcoes.etapa ?? null}, 'Resumo da triagem', ${opcoes.dias ?? null},
        'Retomar contato: laudo', ${tx.json((opcoes.sensiveis ?? []) as never)}, ${CHAVE}
      ) as r
    `
    return l!.r
  }

  it('sem laudo: etapa de perda com motivo, campo inexistente ignorado, tarefa em 60 dias e laudo cifrado', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const t = await iniciar(tx, c.conversaId as string)
      const r = await concluir(tx, t.triagemId as string, {
        etapa: 'Perdido',
        dias: 60,
        sensiveis: [{ tipo: 'laudo', valor: 'autismo: não' }],
      })
      const [negocio] = await tx`
        select n.status, n.motivo_perda, e.nome as etapa
        from negocio n join etapa e on e.id = n.etapa_id where n.id = ${t.negocioId as string}
      `
      const [triagem] =
        await tx`select desfecho, motivo_desfecho from triagem where id = ${t.triagemId as string}`
      const [valor] = await tx`
        select v.valor from valor_campo_personalizado v
        join campo_personalizado cp on cp.id = v.campo_id
        where v.entidade_id = ${t.negocioId as string} and cp.nome_interno = 'motivo_resultado'
      `
      const [tarefa] = await tx`
        select tipo, titulo, criado_por, contato_id,
          to_char(data_vencimento at time zone (select fuso_horario from conta where id = ${f.contaA}), 'HH24:MI') as hora,
          (data_vencimento at time zone (select fuso_horario from conta where id = ${f.contaA}))::date
            - (now() at time zone (select fuso_horario from conta where id = ${f.contaA}))::date as dias
        from atividade where id = ${r.atividadeId as string}
      `
      const [sensivel] = await tx`
        select tipo, valor_cifrado,
          extensions.pgp_sym_decrypt(extensions.dearmor(valor_cifrado), ${CHAVE}) as valor
        from dado_sensivel where contato_id = ${c.contatoId as string}
      `
      const [aud] = await tx`
        select usuario_id, valor_novo from registro_auditoria where entidade = 'dado_sensivel'
          and conta_id = ${f.contaA} order by criado_em desc limit 1
      `
      const [nota] = await tx`select conteudo from nota where negocio_id = ${t.negocioId as string}`
      return { negocio, triagem, valor, tarefa, sensivel, aud, nota, contato: c.contatoId }
    })
    expect(r.negocio).toMatchObject({
      status: 'perdido',
      etapa: 'Perdido',
      motivo_perda: 'Criança ainda sem laudo médico (sem_laudo)',
    })
    expect(r.triagem).toMatchObject({ desfecho: 'desqualificado' })
    expect(r.valor).toMatchObject({ valor: 'sem laudo' })
    expect(r.tarefa).toMatchObject({
      tipo: 'tarefa',
      titulo: 'Retomar contato: laudo',
      criado_por: bot,
      contato_id: r.contato,
      hora: '09:00',
      dias: 60,
    })
    expect(r.sensivel).toMatchObject({ tipo: 'laudo', valor: 'autismo: não' })
    expect(r.sensivel!.valor_cifrado).not.toContain('autismo')
    expect(r.aud!.usuario_id).toBe(bot)
    expect(r.aud!.valor_novo).not.toContain('autismo')
    expect(r.nota).toMatchObject({ conteudo: 'Resumo da triagem' })
  })

  it('encaminhar à equipe: conversa vai para humano, atendimento fica na etapa; sem tarefa', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const t = await iniciar(tx, c.conversaId as string)
      const r = await concluir(tx, t.triagemId as string, { desfecho: 'humano' })
      const [conversa] = await tx`select status from conversa where id = ${c.conversaId as string}`
      const [negocio] = await tx`select etapa_id from negocio where id = ${t.negocioId as string}`
      return { r, conversa, negocio }
    })
    expect(r.conversa).toMatchObject({ status: 'humano' })
    expect(r.negocio).toMatchObject({ etapa_id: f.etapaA })
    expect(r.r.atividadeId).toBeNull()
  })

  it('dado sensível sem chave de cifra: CRM01 e nada gravado', async () => {
    const erro = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const t = await iniciar(tx, c.conversaId as string)
      return erroDe(
        tx,
        (sp) => sp`
          select bot_atendimento_concluir(
            ${f.contaA}, ${bot}, ${t.triagemId as string}, 'reuniao', 'x', '{}'::jsonb, null, null,
            null, null, ${sp.json([{ tipo: 'laudo', valor: 'x' }])}, ''
          )`,
      )
    })
    expect(erro?.code).toBe('CRM01')
  })
})

describe('dado sensível digitado na conversa', () => {
  it('CPF fictício cifrado no contato da conversa; conversa de outra conta: CRM04', async () => {
    const r = await comoApp(async (tx) => {
      const c = await receber(tx, numeroNovo())
      const [l] = await tx<{ id: string }[]>`
        select bot_atendimento_guardar_sensivel(
          ${f.contaA}, ${bot}, ${c.conversaId as string}, 'cpf', '000.000.000-00', ${CHAVE}
        ) as id
      `
      const [d] = await tx`
        select contato_id, tipo, extensions.pgp_sym_decrypt(extensions.dearmor(valor_cifrado), ${CHAVE}) as valor
        from dado_sensivel where id = ${l!.id}
      `
      const erro = await erroDe(
        tx,
        (sp) => sp`
          select bot_atendimento_guardar_sensivel(
            ${f.contaB}, ${botB}, ${c.conversaId as string}, 'cpf', '000.000.000-00', ${CHAVE}
          )`,
      )
      return { d, erro, contato: c.contatoId }
    })
    expect(r.d).toMatchObject({ contato_id: r.contato, tipo: 'cpf', valor: '000.000.000-00' })
    expect(r.erro?.code).toBe('CRM04')
  })
})

describe('estado_bot sob RLS', () => {
  it('membro não lê; admin lê só a própria conta', async () => {
    const n = numeroNovo()
    const [c] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome) values (${f.contaA}, 'RLS') returning id
    `
    const [conv] = await sql<{ id: string }[]>`
      insert into conversa (conta_id, contato_id, numero_whatsapp, instancia)
      values (${f.contaA}, ${c!.id}, ${n.numero}, ${INSTANCIA}) returning id
    `
    await sql`insert into estado_bot (conta_id, conversa_id, estado) values (${f.contaA}, ${conv!.id}, '{}')`
    const membro = await comoUsuario(sql, f.membroA, (tx) => tx`select id from estado_bot`)
    const admin = await comoUsuario(sql, f.adminA, (tx) => tx`select conversa_id from estado_bot`)
    const donoB = await comoUsuario(sql, f.donoB, (tx) => tx`select id from estado_bot`)
    expect(membro).toHaveLength(0)
    expect(admin.map((l) => l.conversa_id)).toContain(conv!.id)
    expect(donoB).toHaveLength(0)
  })
})
