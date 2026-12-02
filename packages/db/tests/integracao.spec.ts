import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  conectar,
  criarFixture,
  erroDe,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
  type Sql,
  type Tx,
} from './helpers'

// Funções das rotas de integração do Atendimento (supabase/migrations/*_integracao_atendimento.sql).
const sql = conectar()
let f: Fixture
const INSTANCIA = `instancia-integracao-${Math.random().toString(36).slice(2, 10)}`

beforeAll(async () => {
  f = await criarFixture(sql)
  await sql`
    insert into canal_whatsapp (conta_id, instancia, numero, conector)
    values (${f.contaA}, ${INSTANCIA}, '5596900000000', 'evolution_baileys')
  `
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

/** Roda `fn` como a role indicada (sem JWT), numa transação sempre desfeita. */
async function comoRole<T>(
  role: 'service_role' | 'anon' | 'authenticated',
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  let resultado: T | undefined
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(`set local role ${role}`)
      resultado = await fn(tx)
      throw new Rollback()
    })
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro
  }
  return resultado as T
}

const PUBLICAS = [
  'integracao_atendimento_criar_conversa(uuid, uuid, text, text, text, text, text, text, text, text, uuid)',
  'integracao_atendimento_gravar_mensagem(uuid, uuid, uuid, autor_mensagem, tipo_mensagem, text, text, text)',
  'integracao_atendimento_atualizar_triagem(uuid, uuid, uuid, text, jsonb, integer)',
  'integracao_atendimento_concluir_triagem(uuid, uuid, uuid, desfecho_triagem, text, jsonb, uuid, text)',
  'integracao_atendimento_registrar_consentimento(uuid, uuid, uuid, text, text, timestamptz)',
]
const INTERNAS = ['definir_autor_integracao(uuid, uuid)', 'integracao_somar_uso(uuid, text)']

const pode = async (role: string, funcao: string) => {
  const [l] = await sql<{ pode: boolean }[]>`
    select has_function_privilege(${role}, ${'public.' + funcao}, 'execute') as pode
  `
  return l!.pode
}

describe('permissões das funções de integração', () => {
  it.each(PUBLICAS)('só service_role executa %s', async (funcao) => {
    expect(await pode('service_role', funcao)).toBe(true)
    expect(await pode('anon', funcao)).toBe(false)
    expect(await pode('authenticated', funcao)).toBe(false)
  })

  it.each(INTERNAS)('ninguém executa direto %s (nem service_role)', async (funcao) => {
    for (const role of ['service_role', 'anon', 'authenticated']) {
      expect(await pode(role, funcao), role).toBe(false)
    }
  })

  it.each([...PUBLICAS, ...INTERNAS])('PUBLIC não executa %s', async (funcao) => {
    const [l] = await sql<{ publico: boolean }[]>`
      select exists (
        select 1
        from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.oid = ${'public.' + funcao}::regprocedure
          and a.grantee = 0
          and a.privilege_type = 'EXECUTE'
      ) as publico
    `
    expect(l!.publico).toBe(false)
  })

  it.each([...PUBLICAS, ...INTERNAS])(
    '%s é security definer com search_path fixo',
    async (funcao) => {
      const [l] = await sql<{ definer: boolean; config: string[] | null }[]>`
      select prosecdef as definer, proconfig as config
      from pg_proc where oid = ${'public.' + funcao}::regprocedure
    `
      expect(l!.definer).toBe(true)
      expect(l!.config).toContain('search_path=public')
    },
  )

  it('service_role não chama definir_autor_integracao para forjar autor', async () => {
    const erro = await comoRole('service_role', (tx) =>
      erroDe(tx, (sp) => sp`select definir_autor_integracao(${f.contaA}, ${f.donoA})`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })
})

describe('autor das ações da integração', () => {
  const criar = (tx: Tx | Sql, usuario: string, numero: string) =>
    tx<{ r: Record<string, string> }[]>`
      select integracao_atendimento_criar_conversa(
        ${f.contaA}, ${usuario}, ${INSTANCIA}, ${numero}, '96', ${numero.slice(4)},
        'Contato', 'bpc_loas', '2026-12-01', 'B1', null
      ) as r
    `

  it('service_role sem JWT grava auditoria com o usuário de sistema', async () => {
    type Autor = { entidade: string; usuario_id: string | null }
    const autores = await comoRole('service_role', async (tx): Promise<Autor[]> => {
      const [linha] = await criar(tx, f.membroA, '5596987001111')
      const r = linha!.r
      const ids = [r.contatoId!, r.negocioId!, r.conversaId!, r.triagemId!]
      return [
        ...(await tx<Autor[]>`
          select entidade, usuario_id from registro_auditoria where entidade_id in ${tx(ids)}
        `),
      ]
    })
    expect(autores.map((a) => a.entidade).sort()).toEqual([
      'contato',
      'conversa',
      'negocio',
      'triagem',
    ])
    expect(autores.every((a) => a.usuario_id === f.membroA)).toBe(true)
  })

  it('autor fica só na transação: depois auth.uid() volta a ser nulo', async () => {
    const dentro = await comoRole('service_role', async (tx): Promise<string | null> => {
      await criar(tx, f.membroA, '5596987002222')
      const [l] = await tx<{ uid: string | null }[]>`select auth.uid() as uid`
      return l!.uid
    })
    expect(dentro).toBe(f.membroA)
    const [l] = await sql<{ uid: string | null }[]>`select auth.uid() as uid`
    expect(l!.uid).toBeNull()
  })

  it.each([
    ['usuário de outra conta', () => f.donoB],
    ['usuário inexistente', () => '00000000-0000-4000-8000-000000000000'],
  ])('recusa %s como autor (42501) sem gravar nada', async (_, usuario) => {
    const erro = await comoRole('service_role', (tx) =>
      erroDe(tx, (sp) => criar(sp, usuario(), '5596987003333')),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
    const [l] =
      await sql`select count(*)::int as n from conversa where numero_whatsapp = '5596987003333'`
    expect(l!.n).toBe(0)
  })

  it('recusa usuário desativado como autor', async () => {
    await sql`update usuario set ativo = false where id = ${f.membroA}`
    try {
      const erro = await comoRole('service_role', (tx) =>
        erroDe(tx, (sp) => criar(sp, f.membroA, '5596987004444')),
      )
      expect(erro?.code).toBe(SEM_PERMISSAO)
    } finally {
      await sql`update usuario set ativo = true where id = ${f.membroA}`
    }
  })
})

describe('auditoria nas tabelas do Atendimento', () => {
  it.each(['conversa', 'triagem', 'consentimento', 'valor_campo_personalizado'])(
    '%s tem trigger de auditoria',
    async (tabela) => {
      const [l] = await sql<{ existe: boolean }[]>`
        select exists (
          select 1 from information_schema.triggers
          where event_object_schema = 'public'
            and event_object_table = ${tabela}
            and action_statement = 'EXECUTE FUNCTION auditar()'
        ) as existe
      `
      expect(l!.existe).toBe(true)
    },
  )
})
