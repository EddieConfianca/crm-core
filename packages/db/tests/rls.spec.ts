import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  comoUsuario,
  conectar,
  criarFixture,
  erroDe,
  eTabelaUnica,
  inserir,
  linhaUnica,
  novaLinha,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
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

// Tabelas por conta. O dono de A tem todas as permissões dentro de A,
// então qualquer acesso dele a B só pode ser barrado pelo isolamento entre contas.
const TABELAS = [
  'empresa',
  'contato',
  'telefone_contato',
  'servico',
  'pipeline',
  'etapa',
  'negocio',
  'atividade',
  'nota',
  'anexo',
  'campo_personalizado',
  'valor_campo_personalizado',
  'evento',
  'automacao',
  'execucao_automacao',
  'importacao',
  'exportacao',
  'registro_auditoria',
  'configuracao_label',
  'configuracao_captura',
  'integracao_google_agenda',
  'chave_api',
  'convite',
  // Módulos (envelope_documento tem PK composta: teste próprio em modulos.spec.ts).
  'conversa',
  'mensagem',
  'triagem',
  'dado_sensivel',
  'estado_bot',
  'consentimento',
  'documento_assinavel',
  'envelope',
  'evento_assinatura',
  'evidencia_final',
  'conta_modulo',
  'canal_whatsapp',
  'roteiro_versao',
  'config_ia',
  'uso_diario',
] as const

async function idDaLinha(tabela: string, conta: 'A' | 'B'): Promise<string> {
  if (eTabelaUnica(tabela)) return linhaUnica(sql, f, tabela, conta)
  return inserir(sql, tabela, await novaLinha(sql, f, tabela, conta))
}

describe.each(TABELAS)('isolamento entre contas: %s', (tabela) => {
  let idA: string
  let idB: string

  beforeAll(async () => {
    idA = await idDaLinha(tabela, 'A')
    idB = await idDaLinha(tabela, 'B')
  })

  it('dono de A vê a linha da própria conta', async () => {
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`select id from ${tx(tabela)} where id = ${idA}`,
    )
    expect(linhas).toHaveLength(1)
  })

  it('dono de A não vê a linha de B', async () => {
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`select id from ${tx(tabela)} where id = ${idB}`,
    )
    expect(linhas).toHaveLength(0)
  })

  it('dono de A não insere linha na conta de B', async () => {
    const linhaB = await novaLinha(sql, f, tabela, 'B')
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`insert into ${sp(tabela)} ${sp(linhaB)}`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('dono de A não atualiza linha de B', async () => {
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`update ${tx(tabela)} set id = id where id = ${idB} returning id`,
    )
    expect(linhas).toHaveLength(0)
  })

  it('dono de A não apaga linha de B', async () => {
    const linhas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`delete from ${tx(tabela)} where id = ${idB} returning id`,
    )
    expect(linhas).toHaveLength(0)
    const [ainda] = await sql`select 1 from ${sql(tabela)} where id = ${idB}`
    expect(ainda).toBeDefined()
  })
})

describe('isolamento: conta e usuario', () => {
  it('dono de A vê só a própria conta', async () => {
    const contas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx<{ id: string }[]>`select id from conta`,
    )
    expect(contas.map((c) => c.id)).toEqual([f.contaA])
  })

  it('dono de A não atualiza nem apaga a conta de B', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      expect(
        await tx`update conta set nome = 'x' where id = ${f.contaB} returning id`,
      ).toHaveLength(0)
      expect(await tx`delete from conta where id = ${f.contaB} returning id`).toHaveLength(0)
    })
  })

  it('ninguém cria conta direto (só o trigger de signup)', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`insert into conta (nome, slug) values ('Nova', ${'nova-' + f.sufixo})`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('dono de A vê só os usuários de A', async () => {
    const usuarios = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx<{ id: string }[]>`select id from usuario`,
    )
    expect(usuarios.map((u) => u.id).sort()).toEqual([f.donoA, f.adminA, f.membroA].sort())
  })

  it('dono de A não altera nem remove usuário de B', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      expect(
        await tx`update usuario set nome = 'x' where id = ${f.donoB} returning id`,
      ).toHaveLength(0)
      expect(await tx`delete from usuario where id = ${f.donoB} returning id`).toHaveLength(0)
    })
  })

  it('ninguém insere usuario direto (só signup/convite)', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`insert into usuario (id, conta_id, nome, email) values (gen_random_uuid(), ${f.contaA}, 'X', 'x@teste.local')`,
      ),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })
})

describe('isolamento: mover linha e entidades de outra conta', () => {
  it('dono de A não move contato da própria conta para B', async () => {
    const id = await inserir(sql, 'contato', await novaLinha(sql, f, 'contato', 'A'))
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`update contato set conta_id = ${f.contaB} where id = ${id}`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('dono de A não cria etapa em pipeline de B', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(
        tx,
        (sp) =>
          sp`insert into etapa (pipeline_id, nome, ordem) values (${f.pipelineB}, 'Invasão', 50)`,
      ),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('dono de A não move etapa própria para pipeline de B', async () => {
    const erro = await comoUsuario(sql, f.donoA, (tx) =>
      erroDe(tx, (sp) => sp`update etapa set pipeline_id = ${f.pipelineB} where id = ${f.etapaA}`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('dono de A não vê etapas de B', async () => {
    const etapas = await comoUsuario(
      sql,
      f.donoA,
      (tx) => tx`select id from etapa where pipeline_id = ${f.pipelineB}`,
    )
    expect(etapas).toHaveLength(0)
  })
})

describe('sem login', () => {
  it('role anon não vê nada', async () => {
    await inserir(sql, 'contato', await novaLinha(sql, f, 'contato', 'A'))
    let total = -1
    try {
      await sql.begin(async (tx) => {
        await tx`set local role anon`
        const [l] = await tx<{ n: number }[]>`
          select (select count(*) from contato)::int + (select count(*) from conta)::int
               + (select count(*) from usuario)::int as n
        `
        total = l!.n
        throw new Error('rollback')
      })
    } catch {
      // rollback proposital
    }
    expect(total).toBe(0)
  })

  it('usuário autenticado sem linha em usuario não vê nada', async () => {
    const linhas = await comoUsuario(
      sql,
      '00000000-0000-0000-0000-00000000dead',
      (tx) => tx`select id from contato union all select id from conta`,
    )
    expect(linhas).toHaveLength(0)
  })

  it('usuário desativado perde o acesso', async () => {
    await sql`update usuario set ativo = false where id = ${f.membroA}`
    try {
      const linhas = await comoUsuario(sql, f.membroA, (tx) => tx`select id from conta`)
      expect(linhas).toHaveLength(0)
    } finally {
      await sql`update usuario set ativo = true where id = ${f.membroA}`
    }
  })
})
