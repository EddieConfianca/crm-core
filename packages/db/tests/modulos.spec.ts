import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  comoUsuario,
  conectar,
  criarFixture,
  erroDe,
  inserir,
  novaLinha,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
  type Sql,
  type Tx,
} from './helpers'

const sql = conectar()
let f: Fixture

beforeAll(async () => {
  f = await criarFixture(sql)
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

/** Roda `fn` com a role indicada (sem JWT), numa transação sempre desfeita. */
async function comoRole<T>(
  conexao: Sql,
  role: 'postgres' | 'service_role' | 'anon' | 'authenticated',
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  let resultado: T | undefined
  try {
    await conexao.begin(async (tx) => {
      if (role !== 'postgres') await tx.unsafe(`set local role ${role}`)
      resultado = await fn(tx)
      throw new Rollback()
    })
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro
  }
  return resultado as T
}

const nova = async (tabela: string, conta: 'A' | 'B' = 'A') =>
  inserir(sql, tabela, await novaLinha(sql, f, tabela, conta))

// Regra 7 do CLAUDE.md: tabelas de evidência são somente inserção, até para service_role.
describe.each(['evento_assinatura', 'evidencia_final', 'documento_assinavel'])(
  'somente inserção: %s',
  (tabela) => {
    let id: string

    beforeAll(async () => {
      id = await nova(tabela)
    })

    it.each(['postgres', 'service_role'] as const)('%s não atualiza', async (role) => {
      const erro = await comoRole(sql, role, (tx) =>
        erroDe(tx, (sp) => sp`update ${sp(tabela)} set conta_id = conta_id where id = ${id}`),
      )
      expect(erro?.code).toBe(SEM_PERMISSAO)
      expect(erro?.message).toContain('somente inserção')
    })

    it.each(['postgres', 'service_role'] as const)('%s não apaga', async (role) => {
      const erro = await comoRole(sql, role, (tx) =>
        erroDe(tx, (sp) => sp`delete from ${sp(tabela)} where id = ${id}`),
      )
      expect(erro?.code).toBe(SEM_PERMISSAO)
      expect(erro?.message).toContain('somente inserção')
    })

    it('dono da conta não atualiza nem apaga', async () => {
      await comoUsuario(sql, f.donoA, async (tx) => {
        const upd = await erroDe(tx, async (sp) => {
          const linhas =
            await sp`update ${sp(tabela)} set conta_id = conta_id where id = ${id} returning id`
          if (linhas.length > 0) throw new Error('update passou')
        })
        // documento_assinavel tem policy de update (RLS deixa passar) e o trigger barra;
        // evento e evidência não têm policy: zero linhas.
        if (upd) expect(upd.code).toBe(SEM_PERMISSAO)
        const del = await erroDe(tx, async (sp) => {
          const linhas = await sp`delete from ${sp(tabela)} where id = ${id} returning id`
          if (linhas.length > 0) throw new Error('delete passou')
        })
        expect(del).toBeNull()
      })
    })

    it('linha continua igual', async () => {
      const [l] = await sql`select 1 from ${sql(tabela)} where id = ${id}`
      expect(l).toBeDefined()
    })

    it('todos os papéis da conta leem', async () => {
      for (const uid of [f.donoA, f.adminA, f.membroA]) {
        const linhas = await comoUsuario(
          sql,
          uid,
          (tx) => tx`select id from ${tx(tabela)} where id = ${id}`,
        )
        expect(linhas).toHaveLength(1)
      }
    })

    it('outra conta não lê', async () => {
      const linhas = await comoUsuario(
        sql,
        f.donoB,
        (tx) => tx`select id from ${tx(tabela)} where id = ${id}`,
      )
      expect(linhas).toHaveLength(0)
    })
  },
)

describe('somente inserção: quem insere', () => {
  it('usuário logado cria documento_assinavel', async () => {
    const linha = await novaLinha(sql, f, 'documento_assinavel', 'A')
    const erro = await comoUsuario(sql, f.membroA, (tx) =>
      erroDe(tx, (sp) => sp`insert into documento_assinavel ${sp(linha)}`),
    )
    expect(erro).toBeNull()
  })

  it.each(['evento_assinatura', 'evidencia_final'])(
    'usuário logado não insere %s (só service_role)',
    async (tabela) => {
      // Evento do cliente (concluido): só o servidor. O escritório só registra os dele (E22).
      const linha = {
        ...(await novaLinha(sql, f, tabela, 'A')),
        ...(tabela === 'evento_assinatura' ? { tipo: 'concluido' } : {}),
      }
      const erro = await comoUsuario(sql, f.donoA, (tx) =>
        erroDe(tx, (sp) => sp`insert into ${sp(tabela)} ${sp(linha)}`),
      )
      expect(erro?.code).toBe(SEM_PERMISSAO)
      const ok = await comoRole(sql, 'service_role', (tx) =>
        erroDe(tx, (sp) => sp`insert into ${sp(tabela)} ${sp(linha)}`),
      )
      expect(ok).toBeNull()
    },
  )
})

describe('envelope_documento (PK composta)', () => {
  let linhaA: Record<string, unknown>
  let linhaB: Record<string, unknown>

  beforeAll(async () => {
    linhaA = await novaLinha(sql, f, 'envelope_documento', 'A')
    linhaB = await novaLinha(sql, f, 'envelope_documento', 'B')
    await sql`insert into envelope_documento ${sql(linhaA)}`
    await sql`insert into envelope_documento ${sql(linhaB)}`
  })

  const lê = (uid: string, l: Record<string, unknown>) =>
    comoUsuario(
      sql,
      uid,
      (tx) =>
        tx`select 1 from envelope_documento where envelope_id = ${l.envelope_id as string} and documento_id = ${l.documento_id as string}`,
    )

  it('dono de A lê a de A e não a de B', async () => {
    expect(await lê(f.donoA, linhaA)).toHaveLength(1)
    expect(await lê(f.donoA, linhaB)).toHaveLength(0)
  })

  it('membro de A insere em A, não em B', async () => {
    const novaA = await novaLinha(sql, f, 'envelope_documento', 'A')
    const novaB = await novaLinha(sql, f, 'envelope_documento', 'B')
    await comoUsuario(sql, f.membroA, async (tx) => {
      expect(await erroDe(tx, (sp) => sp`insert into envelope_documento ${sp(novaA)}`)).toBeNull()
      expect(
        (await erroDe(tx, (sp) => sp`insert into envelope_documento ${sp(novaB)}`))?.code,
      ).toBe(SEM_PERMISSAO)
    })
  })

  it('ninguém apaga', async () => {
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) =>
        tx`delete from envelope_documento where envelope_id = ${linhaA.envelope_id as string} returning 1`,
    )
    expect(linhas).toHaveLength(0)
  })
})

describe('roteiro_versao: publicado não muda', () => {
  let rascunho: string
  let publicado: string

  beforeAll(async () => {
    rascunho = await nova('roteiro_versao')
    publicado = await inserir(sql, 'roteiro_versao', {
      ...(await novaLinha(sql, f, 'roteiro_versao', 'A')),
      publicado: true,
      aprovado_por: f.donoA,
      aprovado_em: new Date(),
    })
  })

  it('admin edita o rascunho e publica', async () => {
    const linhas = await comoUsuario(sql, f.adminA, async (tx) => {
      await tx`update roteiro_versao set definicao = ${tx.json({ etapas: ['M1'] })} where id = ${rascunho}`
      return tx`update roteiro_versao set publicado = true where id = ${rascunho} returning id`
    })
    expect(linhas).toHaveLength(1)
  })

  it('admin não edita roteiro publicado', async () => {
    const erro = await comoUsuario(sql, f.adminA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`update roteiro_versao set definicao = ${sp.json({ etapas: [] })} where id = ${publicado}`,
      ),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
    expect(erro?.message).toContain('já publicado')
  })

  it('nem despublica', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`update roteiro_versao set publicado = false where id = ${publicado}`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it.each(['postgres', 'service_role'] as const)(
    '%s não atualiza nem apaga roteiro publicado',
    async (role) => {
      await comoRole(sql, role, async (tx) => {
        const upd = await erroDe(
          tx,
          (sp) => sp`update roteiro_versao set versao = 99 where id = ${publicado}`,
        )
        expect(upd?.code).toBe(SEM_PERMISSAO)
        const del = await erroDe(tx, (sp) => sp`delete from roteiro_versao where id = ${publicado}`)
        expect(del?.code).toBe(SEM_PERMISSAO)
      })
    },
  )

  it('nova versão é novo registro', async () => {
    const [atual] = await sql<{ chave: string }[]>`
      select chave from roteiro_versao where id = ${publicado}
    `
    const erro = await comoUsuario(sql, f.adminA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`insert into roteiro_versao (conta_id, chave, versao, definicao) values (${f.contaA}, ${atual!.chave}, 2, ${sp.json({ etapas: [] })})`,
      ),
    )
    expect(erro).toBeNull()
  })
})

describe('consentimento: prova LGPD', () => {
  let id: string

  beforeAll(async () => {
    id = await nova('consentimento')
  })

  it.each(['dono', 'admin', 'membro'] as const)('%s não altera nem apaga', async (papel) => {
    const uid = papel === 'dono' ? f.donoA : papel === 'admin' ? f.adminA : f.membroA
    await comoUsuario(sql, uid, async (tx) => {
      expect(
        await tx`update consentimento set aceito_em = now() - interval '1 year' where id = ${id} returning id`,
      ).toHaveLength(0)
      expect(await tx`delete from consentimento where id = ${id} returning id`).toHaveLength(0)
    })
  })

  it('service_role grava a revogação', async () => {
    const linhas = await comoRole(
      sql,
      'service_role',
      (tx) => tx`update consentimento set revogado_em = now() where id = ${id} returning id`,
    )
    expect(linhas).toHaveLength(1)
  })
})

describe('uso_diario: só service_role escreve', () => {
  it('service_role insere e atualiza', async () => {
    const linha = await novaLinha(sql, f, 'uso_diario', 'A')
    const linhas = await comoRole(sql, 'service_role', async (tx) => {
      const [l] = await tx<{ id: string }[]>`insert into uso_diario ${tx(linha)} returning id`
      return tx`update uso_diario set triagens = triagens + 1 where id = ${l!.id} returning id`
    })
    expect(linhas).toHaveLength(1)
  })

  it('dono não zera o próprio uso', async () => {
    const id = await nova('uso_diario')
    await sql`update uso_diario set triagens = 10 where id = ${id}`
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`update uso_diario set triagens = 0 where id = ${id} returning id`,
    )
    expect(linhas).toHaveLength(0)
  })
})

describe('buscar_contato_por_numero', () => {
  let comNove: string // cadastrado com o 9: 96 99123-4567
  let semNove: string // cadastrado antigo, sem o 9: 96 8123-4567
  let fixo: string // fixo: 96 3212-3456
  let deletado: string // 96 99999-0000, contato apagado
  let contaBComNove: string // mesmo número em B

  const contatoComTelefone = async (
    contaId: string,
    ddd: string,
    numero: string,
    deletadoEm: Date | null = null,
  ) => {
    const [c] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome, deletado_em)
      values (${contaId}, 'Contato WhatsApp', ${deletadoEm}) returning id
    `
    await sql`
      insert into telefone_contato (conta_id, contato_id, ddd, telefone_normalizado)
      values (${contaId}, ${c!.id}, ${ddd}, ${numero})
    `
    return c!.id
  }

  beforeAll(async () => {
    comNove = await contatoComTelefone(f.contaA, '96', '991234567')
    semNove = await contatoComTelefone(f.contaA, '96', '81234567')
    fixo = await contatoComTelefone(f.contaA, '96', '32123456')
    deletado = await contatoComTelefone(f.contaA, '96', '999990000', new Date())
    contaBComNove = await contatoComTelefone(f.contaB, '96', '991234567')
  })

  const buscar = async (contaId: string, numero: string) => {
    const [l] = await comoRole(
      sql,
      'service_role',
      (tx) =>
        tx<{ id: string | null }[]>`select buscar_contato_por_numero(${contaId}, ${numero}) as id`,
    )
    return l!.id
  }

  it.each([
    ['5596991234567', 'WhatsApp com o 9'],
    ['559691234567', 'WhatsApp sem o 9'],
    ['+55 (96) 99123-4567', 'formatado com o 9'],
    ['+55 96 9123-4567', 'formatado sem o 9'],
    ['96991234567', 'sem 55, com o 9'],
    ['9691234567', 'sem 55, sem o 9'],
  ])('acha cadastro com o 9 a partir de %s (%s)', async (numero) => {
    expect(await buscar(f.contaA, numero)).toBe(comNove)
  })

  it.each([
    ['5596981234567', 'WhatsApp com o 9'],
    ['559681234567', 'WhatsApp sem o 9'],
  ])('acha cadastro antigo sem o 9 a partir de %s (%s)', async (numero) => {
    expect(await buscar(f.contaA, numero)).toBe(semNove)
  })

  it('acha telefone fixo', async () => {
    expect(await buscar(f.contaA, '559632123456')).toBe(fixo)
  })

  it('ignora contato apagado', async () => {
    expect(deletado).toBeDefined()
    expect(await buscar(f.contaA, '5596999990000')).toBeNull()
  })

  it('não acha número de outra conta', async () => {
    expect(await buscar(f.contaB, '5596991234567')).toBe(contaBComNove)
    expect(await buscar(f.contaA, '5596991234567')).not.toBe(contaBComNove)
  })

  it.each(['', '123', '5596', '55969912345678901', 'abc'])(
    'número inválido (%s) devolve null',
    async (numero) => {
      expect(await buscar(f.contaA, numero)).toBeNull()
    },
  )

  it('número desconhecido devolve null', async () => {
    expect(await buscar(f.contaA, '5511987654321')).toBeNull()
  })

  it.each(['anon', 'authenticated'] as const)('%s não tem permissão de execução', async (role) => {
    const [l] = await sql<{ pode: boolean }[]>`
      select has_function_privilege(${role}, 'public.buscar_contato_por_numero(uuid, text)', 'execute') as pode
    `
    expect(l!.pode).toBe(false)
  })

  it('PUBLIC não tem permissão de execução', async () => {
    const [l] = await sql<{ publico: boolean }[]>`
      select exists (
        select 1
        from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.oid = 'public.buscar_contato_por_numero(uuid, text)'::regprocedure
          and a.grantee = 0
          and a.privilege_type = 'EXECUTE'
      ) as publico
    `
    expect(l!.publico).toBe(false)
  })

  it.each(['anon', 'authenticated'] as const)('%s chamando recebe 42501', async (role) => {
    const erro = await comoRole(sql, role, (tx) =>
      erroDe(tx, (sp) => sp`select buscar_contato_por_numero(${f.contaA}, '5596991234567')`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('usuário logado (dono) também recebe 42501', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`select buscar_contato_por_numero(${f.contaA}, '5596991234567')`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })
})

// Caixa de conversas (E10): view de leitura com security_invoker, sob as policies das tabelas.
describe('conversa_resumo', () => {
  let conversaA: string
  let conversaB: string

  beforeAll(async () => {
    conversaA = await nova('conversa', 'A')
    conversaB = await nova('conversa', 'B')
    await inserir(sql, 'mensagem', {
      ...(await novaLinha(sql, f, 'mensagem', 'A')),
      conversa_id: conversaA,
      conteudo: 'última da A',
    })
    await inserir(sql, 'triagem', {
      ...(await novaLinha(sql, f, 'triagem', 'A')),
      conversa_id: conversaA,
      etapa_atual: 'M4',
    })
  })

  it('conta A vê só as suas, com última mensagem e triagem', async () => {
    const linhas = await comoUsuario(
      sql,
      f.membroA,
      (tx) =>
        tx<
          {
            id: string
            conta_id: string
            ultima_conteudo: string | null
            triagem_etapa: string | null
          }[]
        >`
        select id, conta_id, ultima_conteudo, triagem_etapa from conversa_resumo`,
    )
    expect(linhas.length).toBeGreaterThan(0)
    expect(linhas.every((l) => l.conta_id === f.contaA)).toBe(true)
    const a = linhas.find((l) => l.id === conversaA)
    expect(a?.ultima_conteudo).toBe('última da A')
    expect(a?.triagem_etapa).toBe('M4')
  })

  it('conta B não vê conversa da A', async () => {
    const ids = await comoUsuario(
      sql,
      f.donoB,
      (tx) => tx<{ id: string }[]>`select id from conversa_resumo`,
    )
    expect(ids.map((l) => l.id)).toContain(conversaB)
    expect(ids.map((l) => l.id)).not.toContain(conversaA)
  })

  it('anon não lê a view', async () => {
    const erro = await comoRole(sql, 'anon', (tx) =>
      erroDe(tx, (sp) => sp`select id from conversa_resumo`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })
})
