import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  conectar,
  criarFixture,
  erroDe,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
  type Tx,
} from './helpers'

// Processos e publicações (supabase/migrations/*_processos_regras.sql).
const sql = conectar()
let f: Fixture
let bot: string
let botB: string
let advA: string
let advB: string
const PROC = '00012345620268040001'

beforeAll(async () => {
  f = await criarFixture(sql)
  bot = randomUUID()
  botB = randomUUID()
  await sql`
    insert into usuario (id, conta_id, nome, email, papel) values
      (${bot}, ${f.contaA}, 'Bot', ${`bot@sistema.pa-${f.sufixo}.local`}, 'membro'),
      (${botB}, ${f.contaB}, 'Bot', ${`bot@sistema.pb-${f.sufixo}.local`}, 'membro')
  `
  const [a] = await sql<{ id: string }[]>`
    insert into advogado_monitorado (conta_id, nome, oab, uf)
    values (${f.contaA}, 'Advogado A', '20001', 'AM') returning id
  `
  const [b] = await sql<{ id: string }[]>`
    insert into advogado_monitorado (conta_id, nome, oab, uf)
    values (${f.contaB}, 'Advogado B', '999', 'SP') returning id
  `
  advA = a!.id
  advB = b!.id
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

/** Transação desfeita no fim; `como` troca o papel no meio (usuário logado ou o app). */
async function emTransacao<T>(
  fn: (tx: Tx, como: (quem: string | 'app') => Promise<void>) => Promise<T>,
): Promise<T> {
  let resultado: T | undefined
  try {
    await sql.begin(async (tx) => {
      const como = async (quem: string) => {
        await tx.unsafe('reset role')
        if (quem === 'app') {
          await tx.unsafe('set local role service_role')
          return
        }
        // djen_registrar fixa o autor (request.jwt.claim.sub) até o fim da transação: trocar os dois.
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: quem, role: 'authenticated' })}, true)`
        await tx`select set_config('request.jwt.claim.sub', ${quem}, true)`
        await tx.unsafe('set local role authenticated')
      }
      resultado = await fn(tx, como)
      throw new Rollback()
    })
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro
  }
  return resultado as T
}

function pub(chave: string, extra: Record<string, unknown> = {}) {
  return {
    chave,
    fonte: 'djen',
    idExterno: chave,
    disponibilizadaEm: '2026-12-22',
    numeroProcesso: PROC,
    tribunal: 'TJAM',
    orgao: '1ª Vara',
    tipoComunicacao: 'Intimação',
    tipoDocumento: 'Despacho',
    classe: 'Procedimento Comum',
    meio: 'D',
    link: null,
    texto: `Texto de teste ${chave}`,
    ...extra,
  }
}

async function registrar(
  tx: Tx,
  lista: unknown[],
  conta = f.contaA,
  usuario = bot,
  adv = advA,
  erro: string | null = null,
) {
  const [r] = await tx<{ r: { novas: number; repetidas: number } }[]>`
    select djen_registrar(${conta}, ${usuario}, ${adv}, ${tx.json(lista as never)}, ${erro}) as r
  `
  return r!.r
}

describe('permissões das funções do agendador', () => {
  it('só o service_role executa djen_monitorados e djen_registrar', async () => {
    for (const funcao of [
      'djen_monitorados(interval)',
      'djen_registrar(uuid, uuid, uuid, jsonb, text)',
    ]) {
      const [l] = await sql<{ app: boolean; usuario: boolean; anonimo: boolean }[]>`
        select has_function_privilege('service_role', ${funcao}, 'execute') as app,
          has_function_privilege('authenticated', ${funcao}, 'execute') as usuario,
          has_function_privilege('anon', ${funcao}, 'execute') as anonimo
      `
      expect(l).toEqual({ app: true, usuario: false, anonimo: false })
    }
  })
})

describe('djen_monitorados', () => {
  it('lista os advogados sem busca recente, com o usuário Bot da conta', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      const [l] = await tx<{ r: { id: string; contaId: string; usuarioId: string }[] }[]>`
        select djen_monitorados() as r
      `
      const a = l!.r.find((x) => x.id === advA)
      expect(a).toMatchObject({ contaId: f.contaA, usuarioId: bot })
    })
  })

  it('não lista quem buscou há pouco, a não ser que peçam "Buscar agora"', async () => {
    await emTransacao(async (tx, como) => {
      await tx`update advogado_monitorado set ultima_sincronizacao_em = now() where id = ${advA}`
      await como('app')
      let [l] = await tx<{ r: { id: string }[] }[]>`select djen_monitorados() as r`
      expect(l!.r.some((x) => x.id === advA)).toBe(false)
      await tx.unsafe('reset role')
      await tx`update advogado_monitorado set sincronizar_agora = true where id = ${advA}`
      await como('app')
      ;[l] = await tx<{ r: { id: string }[] }[]>`select djen_monitorados() as r`
      expect(l!.r.some((x) => x.id === advA)).toBe(true)
    })
  })
})

describe('djen_registrar', () => {
  it('primeira busca importa o histórico sem criar tarefa', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      const r = await registrar(tx, [pub('k1'), pub('k2')])
      expect(r).toEqual({ novas: 2, repetidas: 0 })
      await tx.unsafe('reset role')
      const tarefas = await tx`
        select 1 from atividade where conta_id = ${f.contaA} and titulo like 'Ler %publica%'
      `
      expect(tarefas).toHaveLength(0)
      const [a] = await tx<{ ultima: Date | null; agora: boolean }[]>`
        select ultima_sincronizacao_em as ultima, sincronizar_agora as agora
        from advogado_monitorado where id = ${advA}
      `
      expect(a!.ultima).not.toBeNull()
      expect(a!.agora).toBe(false)
    })
  })

  it('busca seguinte: repetida não duplica e a nova vira uma tarefa só', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      await registrar(tx, [pub('k1')])
      const r = await registrar(tx, [pub('k1'), pub('k3'), pub('k4')])
      expect(r).toEqual({ novas: 2, repetidas: 1 })
      await tx.unsafe('reset role')
      const pubs = await tx`select 1 from publicacao where conta_id = ${f.contaA}`
      expect(pubs).toHaveLength(3)
      const tarefas = await tx<{ titulo: string; criado_por: string }[]>`
        select titulo, criado_por from atividade
        where conta_id = ${f.contaA} and titulo like 'Ler %publica%'
      `
      expect(tarefas).toEqual([{ titulo: 'Ler 2 publicações novas', criado_por: bot }])
    })
  })

  it('a mesma publicação vinda de outra fonte só ganha a fonte', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      await registrar(tx, [pub('k1')])
      const r = await registrar(tx, [pub('k1', { fonte: 'dje_am' })])
      expect(r).toEqual({ novas: 0, repetidas: 1 })
      await tx.unsafe('reset role')
      const [l] = await tx<{ fontes: string[] }[]>`
        select fontes from publicacao where conta_id = ${f.contaA} and chave = 'k1'
      `
      expect(l!.fontes).toEqual(['dje_am', 'djen'])
    })
  })

  it('liga ao processo cadastrado; processo criado depois puxa as publicações', async () => {
    await emTransacao(async (tx, como) => {
      const [p] = await tx<{ id: string }[]>`
        insert into processo (conta_id, numero) values (${f.contaA}, ${PROC}) returning id
      `
      await como('app')
      await registrar(tx, [pub('k1'), pub('k2', { numeroProcesso: '11112345620268040001' })])
      await tx.unsafe('reset role')
      const [l] = await tx<{ processo_id: string }[]>`
        select processo_id from publicacao where conta_id = ${f.contaA} and chave = 'k1'
      `
      expect(l!.processo_id).toBe(p!.id)
      const [p2] = await tx<{ id: string }[]>`
        insert into processo (conta_id, numero) values (${f.contaA}, '11112345620268040001')
        returning id
      `
      const [l2] = await tx<{ processo_id: string }[]>`
        select processo_id from publicacao where conta_id = ${f.contaA} and chave = 'k2'
      `
      expect(l2!.processo_id).toBe(p2!.id)
    })
  })

  it('erro na busca só fica registrado', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      const r = await registrar(tx, [], f.contaA, bot, advA, 'DJEN fora do ar')
      expect(r).toEqual({ novas: 0, repetidas: 0 })
      await tx.unsafe('reset role')
      const [a] = await tx<{ erro: string; ultima: Date | null }[]>`
        select ultimo_erro as erro, ultima_sincronizacao_em as ultima
        from advogado_monitorado where id = ${advA}
      `
      expect(a).toEqual({ erro: 'DJEN fora do ar', ultima: null })
    })
  })

  it('não grava em outra conta (advogado ou usuário de outra conta)', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      const e1 = await erroDe(tx, (sp) => registrar(sp, [pub('x')], f.contaA, bot, advB))
      expect(e1?.code).toBe('CRM04')
      const e2 = await erroDe(tx, (sp) => registrar(sp, [pub('x')], f.contaA, botB, advA))
      expect(e2?.code).toBe(SEM_PERMISSAO)
    })
  })
})

describe('RLS', () => {
  it('cada conta só vê o que é seu', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      await registrar(tx, [pub('k1')])
      await como(f.donoB)
      expect(await tx`select 1 from publicacao where conta_id = ${f.contaA}`).toHaveLength(0)
      expect(await tx`select 1 from advogado_monitorado where id = ${advA}`).toHaveLength(0)
      await como(f.membroA)
      expect(await tx`select 1 from publicacao where conta_id = ${f.contaA}`).toHaveLength(1)
    })
  })

  it('usuário não insere publicação; só marca como lida', async () => {
    await emTransacao(async (tx, como) => {
      await como('app')
      await registrar(tx, [pub('k1')])
      await como(f.membroA)
      const e = await erroDe(
        tx,
        (sp) => sp`
          insert into publicacao (conta_id, chave, fontes, disponibilizada_em, texto)
          values (${f.contaA}, 'falsa', array['manual'], '2026-12-22', 'x')
        `,
      )
      expect(e?.code).toBe(SEM_PERMISSAO)
      const lidas = await tx`
        update publicacao set lida_em = now(), lida_por = ${f.membroA}
        where conta_id = ${f.contaA} returning id
      `
      expect(lidas).toHaveLength(1)
      const e2 = await erroDe(
        tx,
        (sp) => sp`update publicacao set texto = 'alterado' where conta_id = ${f.contaA}`,
      )
      expect(e2?.code).toBe('CRM02')
    })
  })

  it('só admin cadastra advogado monitorado; membro cria processo', async () => {
    await emTransacao(async (tx, como) => {
      await como(f.membroA)
      const e = await erroDe(
        tx,
        (sp) => sp`
          insert into advogado_monitorado (conta_id, nome, oab, uf)
          values (${f.contaA}, 'Outro', '123', 'AM')
        `,
      )
      expect(e?.code).toBe(SEM_PERMISSAO)
      const p = await tx`
        insert into processo (conta_id, numero, criado_por)
        values (${f.contaA}, ${PROC}, ${f.membroA}) returning id
      `
      expect(p).toHaveLength(1)
      await como(f.adminA)
      const a = await tx`
        insert into advogado_monitorado (conta_id, nome, oab, uf)
        values (${f.contaA}, 'Outro', '123', 'AM') returning id
      `
      expect(a).toHaveLength(1)
    })
  })

  it('valida OAB, UF e número do processo', async () => {
    await emTransacao(async (tx) => {
      const consultas = [
        (sp: Tx) =>
          sp`insert into advogado_monitorado (conta_id, nome, oab, uf) values (${f.contaA}, 'X', '10.728', 'AM')`,
        (sp: Tx) =>
          sp`insert into advogado_monitorado (conta_id, nome, oab, uf) values (${f.contaA}, 'X', '1', 'am')`,
        (sp: Tx) => sp`insert into processo (conta_id, numero) values (${f.contaA}, '123')`,
      ]
      for (const consulta of consultas) {
        const e = await erroDe(tx, consulta)
        expect(e?.code).toBe('23514')
      }
    })
  })
})
