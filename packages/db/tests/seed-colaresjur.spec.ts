import { createHash, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  camposComOpcoes,
  NOME_ESCRITORIO,
  PIPELINES,
  ROTEIROS,
  SERVICOS,
} from '../seed/colaresjur/config'
import { ErroSeed, seedColaresJur, type ResultadoSeed } from '../seed/colaresjur/seed'
import { conectar, criarUsuarioAuth } from './helpers'

// Seed da conta mestre (T8): roda numa conta criada pelo signup real, duas vezes.
const sql = conectar()
const sufixo = randomUUID().slice(0, 8)
const DONO = `dono-colaresjur-${sufixo}@teste.local`
const INSTANCIA = `colaresjur-${sufixo}`
const usuarios: string[] = []
let contaId: string
let outraConta: string
let primeira: ResultadoSeed
let segunda: ResultadoSeed

async function cadastrar(email: string, nomeEmpresa: string) {
  const id = await criarUsuarioAuth(sql, email, { nome: 'Dono', nome_empresa: nomeEmpresa })
  usuarios.push(id)
  const [u] = await sql<{ conta_id: string }[]>`select conta_id from usuario where id = ${id}`
  return u!.conta_id
}

/** Tudo o que o seed toca na conta, para comparar rodadas. */
async function retrato(conta: string) {
  const [r] = await sql`
    select
      (select plano from conta where id = ${conta}) as plano,
      (select json_agg(x order by x.id) from configuracao_label x where conta_id = ${conta}) as labels,
      (select json_agg(x order by x.id) from servico x where conta_id = ${conta}) as servicos,
      (select json_agg(x order by x.id) from pipeline x where conta_id = ${conta}) as pipelines,
      (select json_agg(e order by e.id) from etapa e join pipeline p on p.id = e.pipeline_id
        where p.conta_id = ${conta}) as etapas,
      (select json_agg(x order by x.id) from campo_personalizado x where conta_id = ${conta}) as campos,
      (select json_agg(x order by x.id) from usuario x where conta_id = ${conta}) as usuarios,
      (select json_agg(x order by x.id) from conta_modulo x where conta_id = ${conta}) as modulos,
      (select json_agg(x order by x.id) from canal_whatsapp x where conta_id = ${conta}) as canais,
      (select json_agg(x order by x.id) from chave_api x where conta_id = ${conta}) as chaves
  `
  return r!
}

const etapasDe = (conta: string, pipeline: string) =>
  sql<{ id: string; nome: string; tipo: string; ordem: number }[]>`
    select e.id, e.nome, e.tipo, e.ordem from etapa e join pipeline p on p.id = e.pipeline_id
    where p.conta_id = ${conta} and p.nome = ${pipeline} order by e.ordem
  `

let negocioNaEtapaDoSignup: string
let antesDeOutra: Awaited<ReturnType<typeof retrato>>

beforeAll(async () => {
  contaId = await cadastrar(DONO, `ColaresJur ${sufixo}`)
  outraConta = await cadastrar(`outro-${sufixo}@teste.local`, `Outra ${sufixo}`)
  antesDeOutra = await retrato(outraConta)

  // Negócio que já estava na etapa "Proposta" do funil genérico antes do seed.
  const [c] = await sql<{ id: string }[]>`
    insert into contato (conta_id, nome) values (${contaId}, 'Lead antigo') returning id
  `
  const [n] = await sql<{ id: string }[]>`
    insert into negocio (conta_id, contato_id, pipeline_id, etapa_id)
    select ${contaId}, ${c!.id}, p.id, e.id
    from pipeline p join etapa e on e.pipeline_id = p.id
    where p.conta_id = ${contaId} and e.nome = 'Proposta'
    returning id
  `
  negocioNaEtapaDoSignup = n!.id

  const opcoes = {
    donoEmail: DONO.toUpperCase(),
    canal: { instancia: INSTANCIA, numero: '+55 (96) 99999-0000' },
    gerarChave: true,
  }
  primeira = await seedColaresJur(sql, opcoes)
  segunda = await seedColaresJur(sql, opcoes)
})

afterAll(async () => {
  await sql`delete from conta where id in (select conta_id from usuario where id in ${sql(usuarios)})`
  await sql`delete from auth.users where id in ${sql(usuarios)}`
  await sql.end()
})

describe('primeira rodada', () => {
  it('acha a conta pelo e-mail do dono (sem diferenciar maiúsculas)', () => {
    expect(primeira.contaId).toBe(contaId)
    expect(primeira.mudancas.length).toBeGreaterThan(0)
  })

  it('plano interno e label Serviço -> Benefício', async () => {
    const r = await retrato(contaId)
    expect(r.plano).toBe('interno')
    expect(r.labels.map((l: { chave: string; valor: string }) => [l.chave, l.valor])).toEqual([
      ['Servico', 'Benefício'],
    ])
  })

  it('cria os 5 serviços', async () => {
    const s = await sql<{ nome: string }[]>`
      select nome from servico where conta_id = ${contaId} order by ordem
    `
    expect(s.map((x) => x.nome)).toEqual(SERVICOS.map((x) => x.nome))
  })

  it.each(PIPELINES.map((p) => [p.nome, p]))(
    'pipeline %s com as etapas, tipos e ordem',
    async (nome, p) => {
      const etapas = await etapasDe(contaId, nome)
      expect(etapas.map((e) => [e.nome, e.tipo, e.ordem])).toEqual(
        p.etapas.map((e, i) => [e.nome, e.tipo, i]),
      )
    },
  )

  it('Comercial é o único padrão e reaproveita o funil do signup', async () => {
    const ps = await sql<{ nome: string; padrao: boolean }[]>`
      select nome, padrao from pipeline where conta_id = ${contaId} order by nome
    `
    expect(ps).toEqual([
      { nome: 'Comercial', padrao: true },
      { nome: 'Operação', padrao: false },
    ])
  })

  it('negócio que estava em "Proposta" continua na mesma etapa, agora "Reunião agendada"', async () => {
    const [n] = await sql<{ nome: string }[]>`
      select e.nome from negocio n join etapa e on e.id = n.etapa_id
      where n.id = ${negocioNaEtapaDoSignup}
    `
    expect(n!.nome).toBe('Reunião agendada')
  })

  it('cria os campos personalizados de negócio com tipo e opções', async () => {
    const campos = await sql<{ nome_interno: string; tipo: string; opcoes: string[] | null }[]>`
      select nome_interno, tipo, opcoes from campo_personalizado
      where conta_id = ${contaId} and entidade = 'negocio' order by ordem
    `
    expect(campos).toEqual(
      camposComOpcoes().map((c) => ({
        nome_interno: c.nomeInterno,
        tipo: c.tipo,
        opcoes: c.opcoes ?? null,
      })),
    )
    const roteiro = campos.find((c) => c.nome_interno === 'roteiro_triagem')!
    expect(roteiro.opcoes).toEqual(ROTEIROS.map((r) => r.chave))
  })

  it('nenhum campo de CPF ou saúde', async () => {
    const campos = await sql<{ nome_interno: string }[]>`
      select nome_interno from campo_personalizado where conta_id = ${contaId}
    `
    for (const c of campos) expect(c.nome_interno).not.toMatch(/cpf|cid|laudo|diagn|saude/)
  })

  it('usuário de sistema Bot ativo, membro, sem login', async () => {
    const [b] =
      await sql`select nome, papel, ativo, conta_id from usuario where id = ${primeira.botId}`
    expect(b).toEqual({ nome: 'Bot', papel: 'membro', ativo: true, conta_id: contaId })
    const auth = await sql`select 1 from auth.users where id = ${primeira.botId}`
    expect(auth).toHaveLength(0)
  })

  it('módulos atendimento e assinatura ativos', async () => {
    const m = await sql<{ modulo: string; ativo: boolean }[]>`
      select modulo, ativo from conta_modulo where conta_id = ${contaId} order by modulo::text
    `
    expect(m).toEqual([
      { modulo: 'assinatura', ativo: true },
      { modulo: 'atendimento', ativo: true },
    ])
  })

  it('canal de WhatsApp com número só em dígitos, bot desligado e nome do escritório', async () => {
    const [c] = await sql`
      select numero, conector, bot_ativo, nome_escritorio from canal_whatsapp
      where instancia = ${INSTANCIA}
    `
    expect(c).toEqual({
      numero: '5596999990000',
      conector: 'evolution_baileys',
      bot_ativo: false,
      nome_escritorio: NOME_ESCRITORIO,
    })
  })

  it('nome do escritório: preenche canal antigo vazio e não troca o que já foi editado', async () => {
    const canal = { instancia: INSTANCIA, numero: '5596999990000' }
    await sql`update canal_whatsapp set nome_escritorio = null where instancia = ${INSTANCIA}`
    const r = await seedColaresJur(sql, { donoEmail: DONO, canal })
    expect(r.mudancas).toContain(`canal de WhatsApp ${INSTANCIA}: nome do escritório`)
    await sql`update canal_whatsapp set nome_escritorio = 'Outro Nome' where instancia = ${INSTANCIA}`
    const r2 = await seedColaresJur(sql, { donoEmail: DONO, canal })
    expect(r2.mudancas).toEqual([])
    const [c] = await sql`select nome_escritorio from canal_whatsapp where instancia = ${INSTANCIA}`
    expect(c!.nome_escritorio).toBe('Outro Nome')
    await sql`update canal_whatsapp set nome_escritorio = ${NOME_ESCRITORIO} where instancia = ${INSTANCIA}`
  })

  it('chave de API: valor só no retorno; banco com prefixo + hash, ligada ao Bot', async () => {
    expect(primeira.chaveNova).toMatch(/^crm_[A-Za-z0-9_-]{43}$/)
    const [c] = await sql`
      select prefixo, hash, escopos, usuario_sistema_id from chave_api where conta_id = ${contaId}
    `
    expect(c).toEqual({
      prefixo: primeira.chaveNova!.slice(0, 8),
      hash: createHash('sha256').update(primeira.chaveNova!).digest('hex'),
      escopos: ['atendimento'],
      usuario_sistema_id: primeira.botId,
    })
  })
})

describe('segunda rodada (idempotência)', () => {
  it('não muda nada nem gera outra chave', async () => {
    expect(segunda.mudancas).toEqual([])
    expect(segunda.chaveNova).toBeNull()
    expect(segunda.botId).toBe(primeira.botId)
  })

  it('terceira rodada deixa o banco idêntico', async () => {
    const antes = await retrato(contaId)
    await seedColaresJur(sql, { donoEmail: DONO, gerarChave: true })
    expect(await retrato(contaId)).toEqual(antes)
  })

  it('não toca em outra conta', async () => {
    expect(await retrato(outraConta)).toEqual(antesDeOutra)
  })
})

describe('aditivo: preserva o que a conta mudou', () => {
  it('nova opção de roteiro entra no fim; opção criada pela conta fica', async () => {
    await sql`
      update campo_personalizado set opcoes = '["salario_maternidade", "roteiro_da_conta"]'::jsonb
      where conta_id = ${contaId} and nome_interno = 'roteiro_triagem'
    `
    const r = await seedColaresJur(sql, { donoEmail: DONO })
    expect(r.mudancas).toEqual([
      `campo roteiro_triagem: opções ${ROTEIROS.slice(1)
        .map((x) => x.chave)
        .join(', ')}`,
    ])
    const [c] = await sql<{ opcoes: string[] }[]>`
      select opcoes from campo_personalizado
      where conta_id = ${contaId} and nome_interno = 'roteiro_triagem'
    `
    expect(c!.opcoes).toEqual([
      'salario_maternidade',
      'roteiro_da_conta',
      ...ROTEIROS.slice(1).map((x) => x.chave),
    ])
  })

  it('label e nome de campo editados pela tela não voltam', async () => {
    await sql`update configuracao_label set valor = 'Área' where conta_id = ${contaId}`
    await sql`
      update campo_personalizado set label = 'Anos de CTPS'
      where conta_id = ${contaId} and nome_interno = 'anos_carteira'
    `
    expect((await seedColaresJur(sql, { donoEmail: DONO })).mudancas).toEqual([])
    const [l] = await sql`select valor from configuracao_label where conta_id = ${contaId}`
    expect(l!.valor).toBe('Área')
  })

  it('etapa extra criada pela conta fica depois das da configuração', async () => {
    const [p] = await sql<{ id: string }[]>`
      select id from pipeline where conta_id = ${contaId} and nome = 'Operação'
    `
    await sql`
      insert into etapa (pipeline_id, nome, ordem, tipo) values (${p!.id}, 'Recurso', 0, 'aberta')
    `
    await seedColaresJur(sql, { donoEmail: DONO })
    const etapas = await etapasDe(contaId, 'Operação')
    expect(etapas.map((e) => e.nome)).toEqual([
      ...PIPELINES[1]!.etapas.map((e) => e.nome),
      'Recurso',
    ])
  })

  it('Bot desativado volta a ficar ativo', async () => {
    await sql`update usuario set ativo = false where id = ${primeira.botId}`
    const r = await seedColaresJur(sql, { donoEmail: DONO })
    expect(r.mudancas).toContain('usuário de sistema Bot reativado')
  })
})

describe('erros', () => {
  it('dono inexistente: erro claro', async () => {
    await expect(seedColaresJur(sql, { donoEmail: 'ninguem@teste.local' })).rejects.toThrow(
      ErroSeed,
    )
  })

  it('membro (não dono) com o e-mail não serve', async () => {
    const [b] = await sql<
      { email: string }[]
    >`select email from usuario where id = ${primeira.botId}`
    await expect(seedColaresJur(sql, { donoEmail: b!.email })).rejects.toThrow(ErroSeed)
  })

  it('campo existente com outro tipo: erro e rollback de tudo', async () => {
    const email = `dono-tipo-${sufixo}@teste.local`
    const conta = await cadastrar(email, `Tipo ${sufixo}`)
    await sql`
      insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo)
      values (${conta}, 'negocio', 'anos_carteira', 'Anos', 'texto')
    `
    await expect(seedColaresJur(sql, { donoEmail: email })).rejects.toThrow(/anos_carteira/)
    const [c] = await sql<{ plano: string }[]>`select plano from conta where id = ${conta}`
    expect(c!.plano).toBe('free')
    const s = await sql`select 1 from servico where conta_id = ${conta}`
    expect(s).toHaveLength(0)
  })

  it('instância de outra conta: erro', async () => {
    await sql`
      insert into canal_whatsapp (conta_id, instancia, numero, conector)
      values (${outraConta}, ${'outra-' + sufixo}, '5511900000000', 'evolution_cloud')
    `
    await expect(
      seedColaresJur(sql, {
        donoEmail: DONO,
        canal: { instancia: 'outra-' + sufixo, numero: '5596900000000' },
      }),
    ).rejects.toThrow(/outra conta/)
  })
})
