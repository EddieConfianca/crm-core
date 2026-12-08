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

// Triggers da API base (T6): auditoria, eventos de negócio, status x etapa,
// limite de 9 etapas e referência a registro de outra conta.
const sql = conectar()
let f: Fixture

beforeAll(async () => {
  f = await criarFixture(sql)
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

const LIMITE_ETAPAS = 'CRM01'
const OUTRA_CONTA = 'CRM02'

async function novoContato(tx: Tx, contaId: string, nome = 'Contato') {
  const [c] = await tx<{ id: string }[]>`
    insert into contato (conta_id, nome) values (${contaId}, ${nome}) returning id
  `
  return c!.id
}

async function etapasDe(tx: Tx, pipelineId: string) {
  return tx<{ id: string; tipo: string; ordem: number }[]>`
    select id, tipo, ordem from etapa where pipeline_id = ${pipelineId} order by ordem
  `
}

async function auditoria(tx: Tx, entidadeId: string) {
  return tx<
    {
      usuario_id: string | null
      conta_id: string
      entidade: string
      acao: string
      campo: string | null
      valor_anterior: string | null
      valor_novo: string | null
    }[]
  >`
    select usuario_id, conta_id, entidade, acao, campo, valor_anterior, valor_novo
    from registro_auditoria where entidade_id = ${entidadeId} order by criado_em, campo nulls first
  `
}

async function eventos(tx: Tx, negocioId: string) {
  return tx<{ tipo: string; payload: Record<string, unknown> }[]>`
    select tipo, payload from evento
    where payload->>'negocioId' = ${negocioId}
    order by criado_em, tipo
  `
}

describe('auditoria por trigger', () => {
  it('criar, atualizar por campo e soft delete geram registro com o usuário', async () => {
    await comoUsuario(sql, f.membroA, async (tx) => {
      const id = await novoContato(tx, f.contaA, 'Ana')
      await tx`update contato set nome = 'Ana Maria', email = 'ana@teste.local' where id = ${id}`
      await tx`update contato set deletado_em = now() where id = ${id}`

      await tx`reset role`
      const linhas = await auditoria(tx, id)
      expect(linhas.map((l) => [l.acao, l.campo])).toEqual([
        ['criar', null],
        ['atualizar', 'email'],
        ['atualizar', 'nome'],
        ['remover', null],
      ])
      expect(linhas.every((l) => l.usuario_id === f.membroA && l.conta_id === f.contaA)).toBe(true)
      const nome = linhas.find((l) => l.campo === 'nome')!
      expect([nome.valor_anterior, nome.valor_novo]).toEqual(['Ana', 'Ana Maria'])
    })
  })

  it('update sem mudança real não gera registro', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      const id = await novoContato(tx, f.contaA)
      await tx`update contato set nome = nome where id = ${id}`
      await tx`reset role`
      expect((await auditoria(tx, id)).map((l) => l.acao)).toEqual(['criar'])
    })
  })

  it('etapa (sem conta_id) é auditada com a conta do pipeline', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      const [e] = await tx<{ id: string }[]>`
        insert into etapa (pipeline_id, nome, ordem) values (${f.pipelineA}, 'Nova', 50) returning id
      `
      await tx`delete from etapa where id = ${e!.id}`
      await tx`reset role`
      const linhas = await auditoria(tx, e!.id)
      expect(linhas.map((l) => [l.entidade, l.acao, l.conta_id])).toEqual([
        ['etapa', 'criar', f.contaA],
        ['etapa', 'remover', f.contaA],
      ])
    })
  })

  it.each(['telefone_contato', 'servico', 'pipeline', 'negocio', 'atividade', 'nota', 'empresa'])(
    'tabela %s tem trigger de auditoria',
    async (tabela) => {
      const [t] = await sql<{ n: number }[]>`
        select count(*)::int as n from pg_trigger
        where tgrelid = ${tabela}::regclass and tgname = ${'trg_' + tabela + '_auditoria'}
      `
      expect(t!.n).toBe(1)
    },
  )

  it('apagar a conta inteira (cascade) não quebra na auditoria', async () => {
    const outra = await criarFixture(sql)
    await sql`insert into contato (conta_id, nome) values (${outra.contaA}, 'X')`
    await removerFixture(sql, outra)
  })
})

describe('status x etapa e eventos de negócio', () => {
  it('criar, mover, ganhar e perder geram eventos com payload completo', async () => {
    await comoUsuario(sql, f.membroA, async (tx) => {
      const etapas = await etapasDe(tx, f.pipelineA)
      const aberta1 = etapas.find((e) => e.tipo === 'aberta')!
      const aberta2 = etapas.filter((e) => e.tipo === 'aberta')[1]!
      const ganha = etapas.find((e) => e.tipo === 'ganha')!
      const perdida = etapas.find((e) => e.tipo === 'perdida')!
      const contato = await novoContato(tx, f.contaA)
      const [s] = await tx<{ id: string }[]>`
        insert into servico (conta_id, nome) values (${f.contaA}, 'Previdenciário') returning id
      `
      const [n] = await tx<{ id: string; status: string }[]>`
        insert into negocio (conta_id, contato_id, servico_id, pipeline_id, etapa_id, responsavel_id)
        values (${f.contaA}, ${contato}, ${s!.id}, ${f.pipelineA}, ${aberta1.id}, ${f.membroA})
        returning id, status
      `
      const id = n!.id
      expect(n!.status).toBe('aberto')

      await tx`update negocio set etapa_id = ${aberta2.id} where id = ${id}`
      await tx`update negocio set etapa_id = ${ganha.id} where id = ${id}`
      const [g] = await tx<{ status: string }[]>`select status from negocio where id = ${id}`
      expect(g!.status).toBe('ganho')

      await tx`update negocio set etapa_id = ${perdida.id}, motivo_perda = 'Sem documentos' where id = ${id}`
      const [p] = await tx<{ status: string; motivo_perda: string }[]>`
        select status, motivo_perda from negocio where id = ${id}
      `
      expect(p).toEqual({ status: 'perdido', motivo_perda: 'Sem documentos' })

      // Voltar para etapa aberta reabre e limpa o motivo.
      await tx`update negocio set etapa_id = ${aberta1.id} where id = ${id}`
      const [r] = await tx<{ status: string; motivo_perda: string | null }[]>`
        select status, motivo_perda from negocio where id = ${id}
      `
      expect(r).toEqual({ status: 'aberto', motivo_perda: null })

      // Ganhar sem etapa ganha: só o status muda.
      await tx`update negocio set status = 'ganho' where id = ${id}`

      await tx`reset role`
      const evs = await eventos(tx, id)
      expect(evs.map((e) => e.tipo)).toEqual([
        'negocio.criado',
        'negocio.etapa_alterada',
        'negocio.etapa_alterada',
        'negocio.ganho',
        'negocio.etapa_alterada',
        'negocio.perdido',
        'negocio.etapa_alterada',
        'negocio.ganho',
      ])
      expect(evs[0]!.payload).toEqual({
        negocioId: id,
        pipelineId: f.pipelineA,
        etapaId: aberta1.id,
        etapaAnteriorId: null,
        servicoId: s!.id,
        status: 'aberto',
        responsavelId: f.membroA,
      })
      expect(evs[1]!.payload).toMatchObject({
        etapaId: aberta2.id,
        etapaAnteriorId: aberta1.id,
        status: 'aberto',
      })
      expect(evs[3]!.payload).toMatchObject({
        etapaId: ganha.id,
        etapaAnteriorId: aberta2.id,
        status: 'ganho',
      })
      expect(evs[5]!.payload).toMatchObject({
        status: 'perdido',
        motivo: 'Sem documentos',
      })
      expect(evs[7]!.payload).toMatchObject({
        etapaId: aberta1.id,
        etapaAnteriorId: aberta1.id,
        status: 'ganho',
      })
    })
  })

  it('soft delete e edição comum não geram evento', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      const contato = await novoContato(tx, f.contaA)
      const [n] = await tx<{ id: string }[]>`
        insert into negocio (conta_id, contato_id, pipeline_id, etapa_id)
        values (${f.contaA}, ${contato}, ${f.pipelineA}, ${f.etapaA}) returning id
      `
      await tx`update negocio set valor = 100 where id = ${n!.id}`
      await tx`update negocio set deletado_em = now() where id = ${n!.id}`
      await tx`reset role`
      expect((await eventos(tx, n!.id)).map((e) => e.tipo)).toEqual(['negocio.criado'])
    })
  })
})

describe('limite de 9 etapas', () => {
  it('a 10ª etapa é rejeitada com CRM01', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      const atual = (await etapasDe(tx, f.pipelineA)).length
      for (let i = atual; i < 9; i++) {
        await tx`insert into etapa (pipeline_id, nome, ordem) values (${f.pipelineA}, ${'E' + i}, ${i})`
      }
      const erro = await erroDe(
        tx,
        (sp) => sp`insert into etapa (pipeline_id, nome, ordem) values (${f.pipelineA}, 'E10', 10)`,
      )
      expect(erro?.code).toBe(LIMITE_ETAPAS)
      expect(erro?.message).toBe('Você atingiu o limite de 9 etapas.')
    })
  })

  it('mover etapa para pipeline cheio também é rejeitado', async () => {
    await comoUsuario(sql, f.donoA, async (tx) => {
      const [p] = await tx<{ id: string }[]>`
        insert into pipeline (conta_id, nome) values (${f.contaA}, 'Outro') returning id
      `
      const [e] = await tx<{ id: string }[]>`
        insert into etapa (pipeline_id, nome, ordem) values (${p!.id}, 'Solta', 0) returning id
      `
      const atual = (await etapasDe(tx, f.pipelineA)).length
      for (let i = atual; i < 9; i++) {
        await tx`insert into etapa (pipeline_id, nome, ordem) values (${f.pipelineA}, ${'E' + i}, ${i})`
      }
      const erro = await erroDe(
        tx,
        (sp) => sp`update etapa set pipeline_id = ${f.pipelineA} where id = ${e!.id}`,
      )
      expect(erro?.code).toBe(LIMITE_ETAPAS)
    })
  })
})

describe('referência a registro de outra conta', () => {
  it('negócio não aponta para contato, etapa, pipeline, serviço ou responsável de outra conta', async () => {
    const [contatoB] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome) values (${f.contaB}, 'De B') returning id
    `
    const [servicoB] = await sql<{ id: string }[]>`
      insert into servico (conta_id, nome) values (${f.contaB}, 'De B') returning id
    `
    await comoUsuario(sql, f.donoA, async (tx) => {
      const contatoA = await novoContato(tx, f.contaA)
      const base = {
        conta_id: f.contaA,
        contato_id: contatoA,
        pipeline_id: f.pipelineA,
        etapa_id: f.etapaA,
      }
      const casos = [
        { ...base, contato_id: contatoB!.id },
        { ...base, servico_id: servicoB!.id },
        { ...base, etapa_id: f.etapaB },
        { ...base, pipeline_id: f.pipelineB, etapa_id: f.etapaB },
        { ...base, responsavel_id: f.donoB },
      ]
      for (const caso of casos) {
        const erro = await erroDe(tx, (sp) => sp`insert into negocio ${sp(caso)}`)
        expect(erro?.code, JSON.stringify(caso)).toBe(OUTRA_CONTA)
      }
      // Etapa de outro pipeline da mesma conta também não vale.
      const [p2] = await tx<{ id: string }[]>`
        insert into pipeline (conta_id, nome) values (${f.contaA}, 'P2') returning id
      `
      const [e2] = await tx<{ id: string }[]>`
        insert into etapa (pipeline_id, nome, ordem) values (${p2!.id}, 'X', 0) returning id
      `
      const erro = await erroDe(
        tx,
        (sp) => sp`insert into negocio ${sp({ ...base, etapa_id: e2!.id })}`,
      )
      expect(erro?.code).toBe(OUTRA_CONTA)
      // Caso válido passa.
      expect(await erroDe(tx, (sp) => sp`insert into negocio ${sp(base)}`)).toBeNull()
    })
  })

  it('telefone, atividade, nota e contato não apontam para outra conta', async () => {
    const [contatoB] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome) values (${f.contaB}, 'De B') returning id
    `
    const [empresaB] = await sql<{ id: string }[]>`
      insert into empresa (conta_id, nome) values (${f.contaB}, 'De B') returning id
    `
    const [negocioB] = await sql<{ id: string }[]>`
      insert into negocio (conta_id, contato_id, pipeline_id, etapa_id)
      values (${f.contaB}, ${contatoB!.id}, ${f.pipelineB}, ${f.etapaB}) returning id
    `
    await comoUsuario(sql, f.donoA, async (tx) => {
      const contatoA = await novoContato(tx, f.contaA)
      const casos: [string, Record<string, unknown>][] = [
        [
          'telefone_contato',
          {
            conta_id: f.contaA,
            contato_id: contatoB!.id,
            ddd: '11',
            telefone_normalizado: '911112222',
          },
        ],
        [
          'atividade',
          { conta_id: f.contaA, tipo: 'tarefa', titulo: 'x', contato_id: contatoB!.id },
        ],
        [
          'atividade',
          { conta_id: f.contaA, tipo: 'tarefa', titulo: 'x', negocio_id: negocioB!.id },
        ],
        ['nota', { conta_id: f.contaA, conteudo: 'x', contato_id: contatoB!.id }],
        ['nota', { conta_id: f.contaA, conteudo: 'x', negocio_id: negocioB!.id }],
        ['contato', { conta_id: f.contaA, nome: 'x', empresa_id: empresaB!.id }],
        ['contato', { conta_id: f.contaA, nome: 'x', responsavel_id: f.donoB }],
      ]
      for (const [tabela, linha] of casos) {
        const erro = await erroDe(tx, (sp) => sp`insert into ${sp(tabela)} ${sp(linha)}`)
        expect(erro?.code, `${tabela} ${JSON.stringify(linha)}`).toBe(OUTRA_CONTA)
      }
      const erro = await erroDe(
        tx,
        (sp) => sp`update contato set empresa_id = ${empresaB!.id} where id = ${contatoA}`,
      )
      expect(erro?.code).toBe(OUTRA_CONTA)
    })
  })
})

// Configurações (E10, passo 7): conta alterada pela tela também gera auditoria.
describe('auditoria da conta', () => {
  it('dono altera nome e fuso: uma linha por campo, com o autor', async () => {
    const linhas = await comoUsuario(sql, f.donoA, async (tx) => {
      await tx`update conta set nome = 'Conta A editada', fuso_horario = 'America/Manaus' where id = ${f.contaA}`
      return tx<{ campo: string; usuario_id: string; valor_novo: string }[]>`
        select campo, usuario_id, valor_novo from registro_auditoria
        where entidade = 'conta' and entidade_id = ${f.contaA}
        order by campo`
    })
    expect(linhas.map((l) => [l.campo, l.valor_novo])).toEqual([
      ['fuso_horario', 'America/Manaus'],
      ['nome', 'Conta A editada'],
    ])
    expect(linhas.every((l) => l.usuario_id === f.donoA)).toBe(true)
  })

  it('admin não altera a conta (RLS: só o dono)', async () => {
    const atualizadas = await comoUsuario(sql, f.adminA, async (tx) => {
      const upd = await tx`update conta set nome = 'Tentativa' where id = ${f.contaA}`
      return upd.count
    })
    expect(atualizadas).toBe(0)
  })
})
