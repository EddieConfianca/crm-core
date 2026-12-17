import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  comoUsuario,
  conectar,
  criarFixture,
  erroDe,
  removerFixture,
  type Fixture,
  type Tx,
} from './helpers'

// Google Agenda da Deyzi (supabase/migrations/*_agenda_google_funcoes.sql).
const sql = conectar()
let f: Fixture
const CHAVE = 'chave-de-teste-nao-real'
const TOKEN = 'refresh-token-de-teste'

beforeAll(async () => {
  f = await criarFixture(sql)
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
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: quem, role: 'authenticated' })}, true)`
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

async function conectarAgenda(tx: Tx, token = TOKEN): Promise<string> {
  const [l] = await tx<{ id: string }[]>`
    select agenda_google_conectar(${token}, 'adv@gmail.com', ${CHAVE}) as id
  `
  return l!.id
}

const FUNCOES_APP = [
  'agenda_google_token(uuid, uuid, text)',
  'agenda_do_bot(uuid)',
  'bot_atendimento_marcar_reuniao(uuid, uuid, uuid, timestamptz, text, text, text)',
  'bot_atendimento_tarefa_equipe(uuid, uuid, uuid, text)',
]

const FUNCOES_USUARIO = [
  'agenda_google_conectar(text, text, text)',
  'agenda_google_desconectar(uuid, text)',
  'agenda_definir_do_bot(uuid)',
  'agenda_definir_horarios(uuid, jsonb)',
]

async function pode(role: string, funcao: string) {
  const [l] = await sql<{ pode: boolean }[]>`
    select has_function_privilege(${role}, ${'public.' + funcao}, 'execute') as pode
  `
  return l!.pode
}

describe('permissões', () => {
  it.each(FUNCOES_APP)('%s: só service_role executa', async (funcao) => {
    expect(await pode('service_role', funcao)).toBe(true)
    expect(await pode('anon', funcao)).toBe(false)
    expect(await pode('authenticated', funcao)).toBe(false)
  })

  it.each(FUNCOES_USUARIO)(
    '%s: usuário logado executa (a função confere quem é)',
    async (funcao) => {
      expect(await pode('authenticated', funcao)).toBe(true)
      expect(await pode('anon', funcao)).toBe(false)
    },
  )
})

describe('conectar e ler o token', () => {
  it('guarda o token cifrado, devolve decifrado só ao app e audita sem o token', async () => {
    const r = await emTransacao(async (tx, como) => {
      await como(f.membroA)
      const id = await conectarAgenda(tx)
      await como('app')
      const [linha] = await tx<
        { refresh_token_criptografado: string; usada_pelo_bot: boolean; usuario_id: string }[]
      >`
        select refresh_token_criptografado, usada_pelo_bot, usuario_id from integracao_google_agenda where id = ${id}
      `
      const [t] = await tx<{ r: Record<string, string> }[]>`
        select agenda_google_token(${f.contaA}, ${id}, ${CHAVE}) as r
      `
      const auditoria = await tx<{ texto: string; usuario_id: string | null }[]>`
        select coalesce(valor_novo, '') || coalesce(valor_anterior, '') as texto, usuario_id
        from registro_auditoria where entidade = 'integracao_google_agenda' and entidade_id = ${id}
      `
      const [outra] = await tx<{ r: unknown }[]>`
        select agenda_google_token(${f.contaB}, ${id}, ${CHAVE}) as r
      `
      return { linha: linha!, token: t!.r, auditoria, outraConta: outra!.r }
    })
    expect(r.linha.usuario_id).toBe(f.membroA)
    expect(r.linha.refresh_token_criptografado).not.toContain(TOKEN)
    expect(r.linha.refresh_token_criptografado).toContain('BEGIN PGP MESSAGE')
    expect(r.linha.usada_pelo_bot).toBe(true) // primeira da conta vira a da Deyzi
    expect(r.token).toMatchObject({ refreshToken: TOKEN, calendarId: 'primary' })
    expect(r.auditoria.length).toBeGreaterThan(0)
    for (const a of r.auditoria) {
      expect(a.texto).not.toContain(TOKEN)
      expect(a.texto).not.toContain('PGP')
      expect(a.usuario_id).toBe(f.membroA)
    }
    expect(r.outraConta).toBeNull()
  })

  it('reconectar troca o token e mantém uma linha por usuário', async () => {
    const r = await emTransacao(async (tx, como) => {
      await como(f.membroA)
      const a = await conectarAgenda(tx)
      const b = await conectarAgenda(tx, 'token-novo')
      await como('app')
      const [t] = await tx<{ r: Record<string, string> }[]>`
        select agenda_google_token(${f.contaA}, ${b}, ${CHAVE}) as r
      `
      return { a, b, token: t!.r.refreshToken }
    })
    expect(r.b).toBe(r.a)
    expect(r.token).toBe('token-novo')
  })

  it('desconectar: só a própria; apaga e devolve o token para revogar', async () => {
    const r = await emTransacao(async (tx, como) => {
      await como(f.membroA)
      const id = await conectarAgenda(tx)
      await como(f.adminA)
      const doOutro = await erroDe(
        tx,
        (sp) => sp`select agenda_google_desconectar(${id}, ${CHAVE})`,
      )
      await como(f.membroA)
      const [l] = await tx<{ t: string }[]>`select agenda_google_desconectar(${id}, ${CHAVE}) as t`
      const restantes = await tx`select id from integracao_google_agenda where id = ${id}`
      return { doOutro, token: l!.t, restantes: restantes.length }
    })
    expect(r.doOutro?.code).toBe('CRM04')
    expect(r.token).toBe(TOKEN)
    expect(r.restantes).toBe(0)
  })

  it('a agenda da Deyzi traz o nome do advogado', async () => {
    const r = await emTransacao(async (tx, como) => {
      await como(f.adminA)
      await conectarAgenda(tx)
      await como('app')
      const [l] = await tx<{ r: Record<string, unknown> }[]>`select agenda_do_bot(${f.contaA}) as r`
      return l!.r
    })
    expect(r).toMatchObject({ usuarioId: f.adminA, horarios: null })
    expect(r.nome).toBeTruthy()
  })
})

describe('agenda da Deyzi e horários', () => {
  /** Duas integrações (membro e admin) gravadas de verdade; apagadas no fim. */
  let doMembro: string
  let doAdmin: string

  beforeAll(async () => {
    // Gravadas de verdade (fora de transação desfeita), como cada um conectaria.
    const conectarDe = async (uid: string) => {
      let id = ''
      await sql.begin(async (tx) => {
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: uid, role: 'authenticated' })}, true)`
        await tx.unsafe('set local role authenticated')
        id = await conectarAgenda(tx)
      })
      return id
    }
    doMembro = await conectarDe(f.membroA)
    doAdmin = await conectarDe(f.adminA)
  })

  afterAll(async () => {
    await sql`delete from integracao_google_agenda where id in (${doMembro}, ${doAdmin})`
  })

  it('membro não escolhe a agenda da Deyzi; admin escolhe e só uma fica marcada', async () => {
    const erroMembro = await comoUsuario(sql, f.membroA, (tx) =>
      erroDe(tx, (sp) => sp`select agenda_definir_do_bot(${doAdmin})`),
    )
    expect(erroMembro?.code).toBe('42501')

    const marcadas = await comoUsuario(sql, f.adminA, async (tx) => {
      await tx`select agenda_definir_do_bot(${doAdmin})`
      return tx<{ id: string }[]>`
        select id from integracao_google_agenda where conta_id = ${f.contaA} and usada_pelo_bot
      `
    })
    expect(marcadas.map((l) => l.id)).toEqual([doAdmin])
  })

  it('ninguém muda a agenda da Deyzi nem os horários direto pela tabela', async () => {
    const erro = await comoUsuario(sql, f.membroA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`update integracao_google_agenda set usada_pelo_bot = not usada_pelo_bot where id = ${doMembro}`,
      ),
    )
    expect(erro?.code).toBe('42501')
    const erro2 = await comoUsuario(sql, f.membroA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`update integracao_google_agenda set horarios_bot = '{}'::jsonb where id = ${doMembro}`,
      ),
    )
    expect(erro2?.code).toBe('42501')
  })

  it('horários: o dono da agenda e o admin mudam; outro membro não', async () => {
    const horarios = { duracaoMin: 45 }
    const doDono = await comoUsuario(sql, f.membroA, async (tx) => {
      await tx`select agenda_definir_horarios(${doMembro}, ${sql.json(horarios)})`
      const [l] = await tx<{ h: unknown }[]>`
        select horarios_bot as h from integracao_google_agenda where id = ${doMembro}
      `
      return l!.h
    })
    expect(doDono).toEqual(horarios)

    const doAdminNaDoMembro = await comoUsuario(sql, f.adminA, (tx) =>
      erroDe(tx, (sp) => sp`select agenda_definir_horarios(${doMembro}, null)`),
    )
    expect(doAdminNaDoMembro).toBeNull()

    const membroNaDoAdmin = await comoUsuario(sql, f.membroA, (tx) =>
      erroDe(tx, (sp) => sp`select agenda_definir_horarios(${doAdmin}, null)`),
    )
    expect(membroNaDoAdmin?.code).toBe('42501')
  })
})
