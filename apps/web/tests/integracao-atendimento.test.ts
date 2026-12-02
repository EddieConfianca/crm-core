import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as buscarContato } from '@/app/api/v1/integracoes/atendimento/contato/route'
import { POST as criarConversa } from '@/app/api/v1/integracoes/atendimento/conversas/route'
import { POST as gravarMensagem } from '@/app/api/v1/integracoes/atendimento/conversas/[id]/mensagens/route'
import { PATCH as atualizarTriagem } from '@/app/api/v1/integracoes/atendimento/triagens/[id]/route'
import { POST as concluirTriagem } from '@/app/api/v1/integracoes/atendimento/triagens/[id]/concluir/route'
import { POST as registrarConsentimento } from '@/app/api/v1/integracoes/atendimento/consentimentos/route'
import { POST as criarContatoUsuario } from '@/app/api/v1/contatos/route'
import {
  auditoriaDe,
  cadastrar,
  chamar,
  eventosDe,
  integracaoDe,
  limpar,
  pipelinePadrao,
  sql,
  type Integracao,
  type Usuario,
} from './apoio'

let dono: Usuario
let int: Integracao
let numeroSeq = 0

/** Número de WhatsApp novo a cada chamada (celular com o 9: 96 98xxx-xxxx). */
const novoNumero = () => `559698${String(1_000_000 + ++numeroSeq * 7919).slice(-7)}`

const corpoConversa = (numero: string, extra: Record<string, unknown> = {}) => ({
  numero,
  instancia: int.instancia,
  nome: 'Maria do WhatsApp',
  roteiro: 'salario_maternidade',
  versaoRegras: '2026-12-01',
  etapaAtual: 'M1',
  ...extra,
})

async function novaConversa(numero = novoNumero()) {
  const r = await chamar(criarConversa, { token: int.chave, body: corpoConversa(numero) })
  expect(r.status, JSON.stringify(r.body)).toBe(201)
  return r.body as {
    contatoId: string
    negocioId: string
    conversaId: string
    triagemId: string
    etapaId: string
    pipelineId: string
  }
}

beforeAll(async () => {
  dono = await cadastrar('integracao')
  int = await integracaoDe(dono)
})
afterAll(limpar)

describe('autenticação por chave de API', () => {
  const pedir = (token: string | null) =>
    chamar(buscarContato, { token, query: { numero: '5596991234567' } })

  it('sem chave: 401', async () => {
    const r = await pedir(null)
    expect(r.status).toBe(401)
    expect(r.body.error.code).toBe('NAO_AUTENTICADO')
  })

  it('JWT de usuário não serve como chave: 401', async () => {
    expect((await pedir(dono.token)).status).toBe(401)
  })

  it('chave desconhecida: 401', async () => {
    expect((await pedir('crm_' + 'x'.repeat(43))).status).toBe(401)
  })

  it('chave revogada: 401 com a mesma mensagem da desconhecida', async () => {
    const outra = await integracaoDe(dono)
    await sql`update chave_api set revogada_em = now() where id = ${outra.chaveId}`
    const r = await pedir(outra.chave)
    const desconhecida = await pedir('crm_' + 'y'.repeat(43))
    expect(r.status).toBe(401)
    expect(r.body).toEqual(desconhecida.body)
  })

  it('chave sem o escopo atendimento: 403', async () => {
    const outra = await integracaoDe(dono, { escopos: ['contatos:ler'] })
    const r = await pedir(outra.chave)
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('SEM_PERMISSAO')
  })

  it('módulo atendimento inativo: 403', async () => {
    const u = await cadastrar('sem-modulo')
    const outra = await integracaoDe(u, { modulo: false })
    expect((await pedir(outra.chave)).status).toBe(403)
  })

  it('chave sem usuário de sistema: 403', async () => {
    const outra = await integracaoDe(dono, { bot: false })
    expect((await pedir(outra.chave)).status).toBe(403)
  })

  it('usuário de sistema desativado: 403', async () => {
    const outra = await integracaoDe(dono)
    await sql`update usuario set ativo = false where id = ${outra.botId}`
    expect((await pedir(outra.chave)).status).toBe(403)
  })

  it('grava ultimo_uso_em', async () => {
    const outra = await integracaoDe(dono)
    expect((await pedir(outra.chave)).status).toBe(200)
    const [c] = await sql<{ ultimo_uso_em: Date | null }[]>`
      select ultimo_uso_em from chave_api where id = ${outra.chaveId}
    `
    expect(c!.ultimo_uso_em).not.toBeNull()
    expect(Date.now() - c!.ultimo_uso_em!.getTime()).toBeLessThan(60_000)
  })

  it('o banco guarda só prefixo e hash, nunca a chave', async () => {
    const [c] = await sql<{ prefixo: string; hash: string }[]>`
      select prefixo, hash from chave_api where id = ${int.chaveId}
    `
    expect(c!.prefixo).toBe(int.chave.slice(0, 8))
    expect(c!.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(c!.hash).not.toContain(int.chave)
  })
})

describe('GET /integracoes/atendimento/contato', () => {
  it('número desconhecido: existe = false', async () => {
    const r = await chamar(buscarContato, { token: int.chave, query: { numero: novoNumero() } })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ existe: false, contato: null, conversa: null })
  })

  it('acha contato cadastrado pelo app com e sem o 9º dígito', async () => {
    const c = await chamar(criarContatoUsuario, {
      token: dono.token,
      body: { nome: 'Cliente antigo', telefones: [{ numero: '5596981112222' }] },
    })
    expect(c.status).toBe(201)
    for (const numero of ['5596981112222', '559681112222']) {
      const r = await chamar(buscarContato, { token: int.chave, query: { numero } })
      expect(r.body).toEqual({
        existe: true,
        contato: { id: c.body.id, nome: 'Cliente antigo' },
        conversa: null,
      })
    }
  })

  it('devolve a conversa do contato', async () => {
    const numero = novoNumero()
    const n = await novaConversa(numero)
    const r = await chamar(buscarContato, { token: int.chave, query: { numero } })
    expect(r.body.conversa).toEqual({ id: n.conversaId, status: 'bot' })
  })

  it('número inválido: 400', async () => {
    const r = await chamar(buscarContato, { token: int.chave, query: { numero: '123' } })
    expect(r.status).toBe(400)
    expect(r.body.error.code).toBe('VALIDACAO')
  })

  it('parâmetro desconhecido (contaId): 400', async () => {
    const r = await chamar(buscarContato, {
      token: int.chave,
      query: { numero: novoNumero(), contaId: dono.contaId },
    })
    expect(r.status).toBe(400)
  })
})

describe('POST /integracoes/atendimento/conversas', () => {
  it('cria contato, telefone, negócio na 1ª etapa do pipeline padrão, conversa e triagem', async () => {
    const numero = novoNumero()
    const n = await novaConversa(numero)
    const funil = await pipelinePadrao(dono)
    expect(n.pipelineId).toBe(funil.id)
    expect(n.etapaId).toBe(funil.etapas[0]!.id)

    const [c] = await sql`select * from contato where id = ${n.contatoId}`
    expect(c).toMatchObject({
      conta_id: dono.contaId,
      nome: 'Maria do WhatsApp',
      origem: 'whatsapp',
      origem_detalhe: 'bot:salario_maternidade',
      criado_por: int.botId,
    })
    const [t] = await sql`select * from telefone_contato where contato_id = ${n.contatoId}`
    expect(t).toMatchObject({
      ddd: '96',
      telefone_normalizado: numero.slice(4),
      principal: true,
      label: 'whatsapp',
    })
    const [neg] = await sql`select * from negocio where id = ${n.negocioId}`
    expect(neg).toMatchObject({ contato_id: n.contatoId, criado_por: int.botId, status: 'aberto' })
    const [conv] = await sql`select * from conversa where id = ${n.conversaId}`
    expect(conv).toMatchObject({ numero_whatsapp: numero, instancia: int.instancia, status: 'bot' })
    const [tri] = await sql`select * from triagem where id = ${n.triagemId}`
    expect(tri).toMatchObject({
      conversa_id: n.conversaId,
      negocio_id: n.negocioId,
      roteiro: 'salario_maternidade',
      versao_regras: '2026-12-01',
      etapa_atual: 'M1',
      desfecho: 'em_andamento',
    })
  })

  it('auditoria e eventos assinados pelo Bot', async () => {
    const n = await novaConversa()
    for (const id of [n.contatoId, n.negocioId, n.conversaId, n.triagemId]) {
      const aud = await auditoriaDe(id)
      expect(
        aud.map((a) => a.acao),
        id,
      ).toEqual(['criar'])
      expect(aud[0]!.usuario_id).toBe(int.botId)
    }
    expect((await eventosDe(n.negocioId)).map((e) => e.tipo)).toEqual(['negocio.criado'])
  })

  it('número já cadastrado (sem o 9º dígito): 409 com o contatoId, nada criado', async () => {
    const numero = novoNumero()
    const n = await novaConversa(numero)
    const semNove = numero.slice(0, 4) + numero.slice(5)
    const antes = await sql`select count(*)::int as n from contato where conta_id = ${dono.contaId}`
    const r = await chamar(criarConversa, { token: int.chave, body: corpoConversa(semNove) })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('CONFLITO')
    expect(r.body.error.details).toEqual([{ field: 'contatoId', message: n.contatoId }])
    const depois =
      await sql`select count(*)::int as n from contato where conta_id = ${dono.contaId}`
    expect(depois[0]!.n).toBe(antes[0]!.n)
  })

  it('instância de outra conta ou inexistente: 404 e nada criado (transação)', async () => {
    const numero = novoNumero()
    const r = await chamar(criarConversa, {
      token: int.chave,
      body: corpoConversa(numero, { instancia: 'nao-existe' }),
    })
    expect(r.status).toBe(404)
    const busca = await chamar(buscarContato, { token: int.chave, query: { numero } })
    expect(busca.body.existe).toBe(false)
  })

  it('serviço de outra conta: 404', async () => {
    const outro = await cadastrar('outra-servico')
    const [s] = await sql<{ id: string }[]>`
      insert into servico (conta_id, nome) values (${outro.contaId}, 'Serviço B') returning id
    `
    const r = await chamar(criarConversa, {
      token: int.chave,
      body: corpoConversa(novoNumero(), { servicoId: s!.id }),
    })
    expect(r.status).toBe(404)
  })

  it('contaId no corpo: 400 (corpo estrito)', async () => {
    const r = await chamar(criarConversa, {
      token: int.chave,
      body: corpoConversa(novoNumero(), { contaId: dono.contaId }),
    })
    expect(r.status).toBe(400)
  })

  it('número sem DDD: 400', async () => {
    const r = await chamar(criarConversa, { token: int.chave, body: corpoConversa('991234567') })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe('numero')
  })
})

describe('POST /integracoes/atendimento/conversas/:id/mensagens', () => {
  let n: Awaited<ReturnType<typeof novaConversa>>
  beforeAll(async () => {
    n = await novaConversa()
  })

  const usoHoje = async () => {
    const [u] = await sql<{ mensagens_recebidas: number; triagens: number }[]>`
      select mensagens_recebidas, triagens from uso_diario
      where conta_id = ${dono.contaId} order by dia desc limit 1
    `
    return u ?? { mensagens_recebidas: 0, triagens: 0 }
  }

  it('grava e é idempotente por idExterno', async () => {
    const antes = await usoHoje()
    const corpo = {
      autor: 'cliente',
      conteudo: 'Oi, quero saber do salário-maternidade',
      idExterno: 'wamid.1',
    }
    const r1 = await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: n.conversaId },
      body: corpo,
    })
    expect(r1.status).toBe(201)
    expect(r1.body.criada).toBe(true)
    const r2 = await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: n.conversaId },
      body: corpo,
    })
    expect(r2.status).toBe(200)
    expect(r2.body).toEqual({ id: r1.body.id, criada: false })
    const linhas = await sql`select * from mensagem where conversa_id = ${n.conversaId}`
    expect(linhas).toHaveLength(1)
    expect((await usoHoje()).mensagens_recebidas).toBe(antes.mensagens_recebidas + 1)
  })

  it('mensagem do bot leva o Bot como autor', async () => {
    const r = await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: n.conversaId },
      body: { autor: 'bot', conteudo: 'Olá! Vou te fazer algumas perguntas.' },
    })
    expect(r.status).toBe(201)
    const [m] = await sql`select autor, autor_usuario_id from mensagem where id = ${r.body.id}`
    expect(m).toEqual({ autor: 'bot', autor_usuario_id: int.botId })
  })

  it('idExterno repetido em outra conversa: 409', async () => {
    const outra = await novaConversa()
    await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: outra.conversaId },
      body: { autor: 'cliente', conteudo: 'a', idExterno: 'wamid.repetido' },
    })
    const r = await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: n.conversaId },
      body: { autor: 'cliente', conteudo: 'b', idExterno: 'wamid.repetido' },
    })
    expect(r.status).toBe(409)
  })

  it('sem conteúdo nem mídia: 400', async () => {
    const r = await chamar(gravarMensagem, {
      token: int.chave,
      params: { id: n.conversaId },
      body: { autor: 'cliente' },
    })
    expect(r.status).toBe(400)
  })

  it('conversa inexistente ou id malformado: 404', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'abc']) {
      const r = await chamar(gravarMensagem, {
        token: int.chave,
        params: { id },
        body: { autor: 'cliente', conteudo: 'x' },
      })
      expect(r.status).toBe(404)
    }
  })
})

describe('PATCH /integracoes/atendimento/triagens/:id', () => {
  it('atualiza etapa, mescla campos e audita como Bot', async () => {
    const n = await novaConversa()
    const pedir = (body: unknown) =>
      chamar(atualizarTriagem, {
        token: int.chave,
        params: { id: n.triagemId },
        method: 'PATCH',
        body,
      })
    const r1 = await pedir({ etapaAtual: 'M2', campos: { mesesGestacao: 7 } })
    expect(r1.status).toBe(200)
    const r2 = await pedir({ campos: { trabalhouCarteira: true }, tentativasInvalidas: 1 })
    expect(r2.body).toMatchObject({
      id: n.triagemId,
      etapaAtual: 'M2',
      campos: { mesesGestacao: 7, trabalhouCarteira: true },
      tentativasInvalidas: 1,
      desfecho: 'em_andamento',
    })
    const aud = (await auditoriaDe(n.triagemId)).filter((a) => a.acao === 'atualizar')
    expect(aud.map((a) => a.campo).sort()).toEqual([
      'campos',
      'campos',
      'etapa_atual',
      'tentativas_invalidas',
    ])
    expect(aud.every((a) => a.usuario_id === int.botId)).toBe(true)
  })

  it.each(['cpf', 'CPF_cliente', 'diagnóstico', 'cid10', 'CID', 'laudoMedico', 'rg', 'saúde'])(
    'recusa dado sensível em campos (%s)',
    async (chave) => {
      const n = await novaConversa()
      const r = await chamar(atualizarTriagem, {
        token: int.chave,
        params: { id: n.triagemId },
        method: 'PATCH',
        body: { campos: { [chave]: '123' } },
      })
      expect(r.status).toBe(400)
      const [t] = await sql`select campos from triagem where id = ${n.triagemId}`
      expect(t!.campos).toEqual({})
    },
  )

  it('aceita chaves parecidas que não são dado sensível (cidade, cargo)', async () => {
    const n = await novaConversa()
    const r = await chamar(atualizarTriagem, {
      token: int.chave,
      params: { id: n.triagemId },
      method: 'PATCH',
      body: { campos: { cidade: 'Macapá', cargo: 'Vendedora' } },
    })
    expect(r.status).toBe(200)
    expect(r.body.campos).toEqual({ cidade: 'Macapá', cargo: 'Vendedora' })
  })

  it('recusa dado sensível aninhado', async () => {
    const n = await novaConversa()
    const r = await chamar(atualizarTriagem, {
      token: int.chave,
      params: { id: n.triagemId },
      method: 'PATCH',
      body: { campos: { mae: { cpf: '1' } } },
    })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe('campos.mae.cpf')
  })

  it('corpo vazio: 400', async () => {
    const n = await novaConversa()
    const r = await chamar(atualizarTriagem, {
      token: int.chave,
      params: { id: n.triagemId },
      method: 'PATCH',
      body: {},
    })
    expect(r.status).toBe(400)
  })
})

describe('POST /integracoes/atendimento/triagens/:id/concluir', () => {
  let funil: Awaited<ReturnType<typeof pipelinePadrao>>
  const campo = async (nomeInterno: string, tipo: string, opcoes: string[] | null = null) => {
    await sql`
      insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo, opcoes)
      values (${dono.contaId}, 'negocio', ${nomeInterno}, ${nomeInterno}, ${tipo},
        ${opcoes ? sql.json(opcoes) : null})
    `
  }

  beforeAll(async () => {
    funil = await pipelinePadrao(dono)
    await campo('resultado_triagem', 'selecao', ['reuniao', 'desqualificado', 'humano'])
    await campo('data_parto', 'data')
    await campo('anos_carteira', 'numero')
    await campo('seguro_desemprego', 'booleano')
    await campo('motivo_resultado', 'texto')
  })

  const concluir = (triagemId: string, body: unknown) =>
    chamar(concluirTriagem, { token: int.chave, params: { id: triagemId }, body })

  it('grava desfecho, campos, etapa, nota e evento, tudo como Bot', async () => {
    const n = await novaConversa()
    const destino = funil.etapas[1]!.id
    const r = await concluir(n.triagemId, {
      desfecho: 'reuniao',
      motivo: 'dentro_periodo_graca',
      campos: {
        resultado_triagem: 'reuniao',
        data_parto: '2026-10-15',
        anos_carteira: 4,
        seguro_desemprego: false,
        motivo_resultado: 'Dentro do período de graça',
      },
      etapaId: destino,
      resumo: 'Triagem: salário-maternidade, parto em 15/10/2026, 4 anos de carteira.',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body).toMatchObject({
      triagemId: n.triagemId,
      negocioId: n.negocioId,
      etapaId: destino,
    })

    const [t] =
      await sql`select desfecho, motivo_desfecho, concluida_em from triagem where id = ${n.triagemId}`
    expect(t).toMatchObject({ desfecho: 'reuniao', motivo_desfecho: 'dentro_periodo_graca' })
    expect(t!.concluida_em).not.toBeNull()

    const valores = await sql<{ nome_interno: string; valor: string }[]>`
      select c.nome_interno, v.valor from valor_campo_personalizado v
      join campo_personalizado c on c.id = v.campo_id
      where v.entidade_id = ${n.negocioId} order by 1
    `
    expect(Object.fromEntries(valores.map((v) => [v.nome_interno, v.valor]))).toEqual({
      anos_carteira: '4',
      data_parto: '2026-10-15',
      motivo_resultado: 'Dentro do período de graça',
      resultado_triagem: 'reuniao',
      seguro_desemprego: 'false',
    })

    const [neg] = await sql`select etapa_id from negocio where id = ${n.negocioId}`
    expect(neg!.etapa_id).toBe(destino)
    const [nota] = await sql`select * from nota where id = ${r.body.notaId}`
    expect(nota).toMatchObject({
      negocio_id: n.negocioId,
      contato_id: n.contatoId,
      criado_por: int.botId,
    })

    const ev = await sql<{ payload: Record<string, unknown> }[]>`
      select payload from evento where tipo = 'triagem.concluida' and payload->>'triagemId' = ${n.triagemId}
    `
    expect(ev).toHaveLength(1)
    expect(ev[0]!.payload).toMatchObject({
      desfecho: 'reuniao',
      negocioId: n.negocioId,
      roteiro: 'salario_maternidade',
    })
    expect((await eventosDe(n.negocioId)).map((e) => e.tipo)).toEqual([
      'negocio.criado',
      'negocio.etapa_alterada',
      'triagem.concluida',
    ])

    const autores = await sql<{ usuario_id: string | null }[]>`
      select usuario_id from registro_auditoria
      where entidade_id in (${n.triagemId}, ${n.negocioId}, ${r.body.notaId})
         or (entidade = 'valor_campo_personalizado' and valor_novo like ${'%' + n.negocioId + '%'})
    `
    expect(autores.length).toBeGreaterThan(5)
    expect(autores.every((a) => a.usuario_id === int.botId)).toBe(true)
  })

  it('desfecho humano passa a conversa para humano', async () => {
    const n = await novaConversa()
    const r = await concluir(n.triagemId, { desfecho: 'humano' })
    expect(r.status).toBe(200)
    const [c] = await sql`select status from conversa where id = ${n.conversaId}`
    expect(c!.status).toBe('humano')
  })

  it('triagem já concluída: 409, e PATCH também', async () => {
    const n = await novaConversa()
    expect((await concluir(n.triagemId, { desfecho: 'desqualificado' })).status).toBe(200)
    expect((await concluir(n.triagemId, { desfecho: 'reuniao' })).status).toBe(409)
    const p = await chamar(atualizarTriagem, {
      token: int.chave,
      params: { id: n.triagemId },
      method: 'PATCH',
      body: { etapaAtual: 'M9' },
    })
    expect(p.status).toBe(409)
  })

  it.each([
    [{ campo_inexistente: 'x' }, 'campos.campo_inexistente'],
    [{ anos_carteira: 'quatro' }, 'campos.anos_carteira'],
    [{ data_parto: '15/10/2026' }, 'campos.data_parto'],
    [{ data_parto: '2026-02-30' }, 'campos.data_parto'],
    [{ resultado_triagem: 'talvez' }, 'campos.resultado_triagem'],
    [{ seguro_desemprego: 'sim' }, 'campos.seguro_desemprego'],
  ])('campo inválido %j: 400 e nada muda (transação)', async (campos, field) => {
    const n = await novaConversa()
    const r = await concluir(n.triagemId, {
      desfecho: 'reuniao',
      campos: { motivo_resultado: 'ok', ...campos },
      etapaId: funil.etapas[1]!.id,
      resumo: 'Resumo',
    })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe(field)
    const [t] = await sql`select desfecho from triagem where id = ${n.triagemId}`
    expect(t!.desfecho).toBe('em_andamento')
    const [neg] = await sql`select etapa_id from negocio where id = ${n.negocioId}`
    expect(neg!.etapa_id).toBe(n.etapaId)
    const v = await sql`select 1 from valor_campo_personalizado where entidade_id = ${n.negocioId}`
    expect(v).toHaveLength(0)
    const notas = await sql`select 1 from nota where negocio_id = ${n.negocioId}`
    expect(notas).toHaveLength(0)
  })

  it('desfecho em_andamento não é aceito: 400', async () => {
    const n = await novaConversa()
    expect((await concluir(n.triagemId, { desfecho: 'em_andamento' })).status).toBe(400)
  })

  it('CPF em campos: 400', async () => {
    const n = await novaConversa()
    expect(
      (await concluir(n.triagemId, { desfecho: 'reuniao', campos: { cpf: '1' } })).status,
    ).toBe(400)
  })
})

describe('POST /integracoes/atendimento/consentimentos', () => {
  it('registra o aceite ligado ao contato da conversa, como Bot', async () => {
    const n = await novaConversa()
    const r = await chamar(registrarConsentimento, {
      token: int.chave,
      body: {
        conversaId: n.conversaId,
        finalidade: 'triagem_e_contato',
        versaoTexto: 'v1',
        aceitoEm: '2026-12-02T10:00:00-03:00',
      },
    })
    expect(r.status).toBe(201)
    const [c] = await sql`select * from consentimento where id = ${r.body.id}`
    expect(c).toMatchObject({
      contato_id: n.contatoId,
      conversa_id: n.conversaId,
      versao_texto: 'v1',
    })
    expect(c!.aceito_em.toISOString()).toBe('2026-12-02T13:00:00.000Z')
    const aud = await auditoriaDe(r.body.id)
    expect(aud).toEqual([expect.objectContaining({ acao: 'criar', usuario_id: int.botId })])
  })

  it('data inválida: 400', async () => {
    const n = await novaConversa()
    const r = await chamar(registrarConsentimento, {
      token: int.chave,
      body: { conversaId: n.conversaId, finalidade: 'x', versaoTexto: 'v1', aceitoEm: 'ontem' },
    })
    expect(r.status).toBe(400)
  })
})
