import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as assumir } from '@/app/api/v1/atendimento/conversas/[id]/assumir/route'
import { GET as mensagens } from '@/app/api/v1/atendimento/conversas/[id]/mensagens/route'
import { GET as obter } from '@/app/api/v1/atendimento/conversas/[id]/route'
import { GET as listar } from '@/app/api/v1/atendimento/conversas/route'
import { auditoriaDe, cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// Caixa de conversas (E10, passo 6): leitura e "assumir" pelo usuário logado, sob RLS.
let dono: Usuario
let colega: Usuario
let outra: Usuario
let conversaA: string
let conversaB: string
let contatoA: string

async function ativarModulo(u: Usuario) {
  await sql`
    insert into conta_modulo (conta_id, modulo) values (${u.contaId}, 'atendimento')
    on conflict (conta_id, modulo) do update set ativo = true
  `
}

async function novaConversa(u: Usuario, nome: string, numero: string) {
  const [c] = await sql<{ id: string }[]>`
    insert into contato (conta_id, nome, origem) values (${u.contaId}, ${nome}, 'whatsapp') returning id
  `
  const [cv] = await sql<{ id: string }[]>`
    insert into conversa (conta_id, contato_id, numero_whatsapp, instancia)
    values (${u.contaId}, ${c!.id}, ${numero}, 'teste') returning id
  `
  return { contato: c!.id, conversa: cv!.id }
}

beforeAll(async () => {
  dono = await cadastrar('dona-conversas')
  colega = await membroDe(dono, 'colega-conversas')
  outra = await cadastrar('outra-conversas')
  await ativarModulo(dono)
  await ativarModulo(outra)
  const a = await novaConversa(dono, 'Cliente Conversa', '5596991110001')
  conversaA = a.conversa
  contatoA = a.contato
  conversaB = (await novaConversa(outra, 'Cliente da Outra', '5596991110002')).conversa
  await sql`
    insert into mensagem (conta_id, conversa_id, autor, conteudo, criado_em) values
      (${dono.contaId}, ${conversaA}, 'bot', 'Olá! Como posso ajudar?', now() - interval '2 minutes'),
      (${dono.contaId}, ${conversaA}, 'cliente', 'quero saber do benefício', now() - interval '1 minute')
  `
  await sql`
    insert into triagem (conta_id, conversa_id, contato_id, roteiro, versao_regras, etapa_atual, campos)
    values (${dono.contaId}, ${conversaA}, ${contatoA}, 'bpc_loas', '2026-12-01', 'B2', ${sql.json({ irmaosSolteiros: 2 })})
  `
  await sql`
    insert into consentimento (conta_id, contato_id, conversa_id, finalidade, versao_texto, aceito_em)
    values (${dono.contaId}, ${contatoA}, ${conversaA}, 'triagem_e_contato', 'v1', now())
  `
})
afterAll(limpar)

describe('GET /atendimento/conversas', () => {
  it('lista só a própria conta, com última mensagem e triagem', async () => {
    const r = await chamar(listar, { token: colega.token })
    expect(r.status).toBe(200)
    expect(r.body.data.map((c: { id: string }) => c.id)).toEqual([conversaA])
    expect(r.body.data[0]).toMatchObject({
      contatoNome: 'Cliente Conversa',
      status: 'bot',
      ultimaConteudo: 'quero saber do benefício',
      ultimaAutor: 'cliente',
      triagemRoteiro: 'bpc_loas',
      triagemEtapa: 'B2',
    })
    expect(r.body.meta.total).toBe(1)
  })

  it('filtra por status e por contatoId', async () => {
    const humano = await chamar(listar, { token: dono.token, query: { status: 'humano' } })
    expect(humano.body.data).toEqual([])
    const livres = await chamar(listar, { token: dono.token, query: { assumida: false } })
    expect(livres.body.data).toHaveLength(1)
    const assumidas = await chamar(listar, { token: dono.token, query: { assumida: true } })
    expect(assumidas.body.data).toEqual([])
    const porContato = await chamar(listar, { token: dono.token, query: { contatoId: contatoA } })
    expect(porContato.body.data).toHaveLength(1)
  })

  it('outra conta não vê', async () => {
    const r = await chamar(listar, { token: outra.token })
    expect(r.body.data.map((c: { id: string }) => c.id)).toEqual([conversaB])
  })

  it('status inválido: 400; sem sessão: 401', async () => {
    expect((await chamar(listar, { token: dono.token, query: { status: 'x' } })).status).toBe(400)
    expect((await chamar(listar)).status).toBe(401)
  })
})

describe('GET /atendimento/conversas/:id e /mensagens', () => {
  it('detalhe traz triagem e consentimento', async () => {
    const r = await chamar(obter, { token: dono.token, params: { id: conversaA } })
    expect(r.status).toBe(200)
    expect(r.body.triagem).toMatchObject({
      roteiro: 'bpc_loas',
      etapaAtual: 'B2',
      campos: { irmaosSolteiros: 2 },
      desfecho: 'em_andamento',
    })
    expect(r.body.consentimento).toMatchObject({ finalidade: 'triagem_e_contato' })
  })

  it('mensagens da mais nova para a mais antiga', async () => {
    const r = await chamar(mensagens, { token: dono.token, params: { id: conversaA } })
    expect(r.status).toBe(200)
    expect(r.body.data.map((m: { conteudo: string }) => m.conteudo)).toEqual([
      'quero saber do benefício',
      'Olá! Como posso ajudar?',
    ])
  })

  it('conversa de outra conta: 404', async () => {
    const params = { id: conversaB }
    expect((await chamar(obter, { token: dono.token, params })).status).toBe(404)
    expect((await chamar(mensagens, { token: dono.token, params })).status).toBe(404)
    expect((await chamar(assumir, { token: dono.token, params })).status).toBe(404)
  })
})

describe('POST /atendimento/conversas/:id/assumir', () => {
  it('assume: status humano, quem assumiu e auditoria', async () => {
    const r = await chamar(assumir, { token: colega.token, params: { id: conversaA } })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({
      status: 'humano',
      assumidaPor: colega.id,
      assumidaPorNome: expect.any(String),
    })
    expect(r.body.assumidaEm).toBeTruthy()
    const aud = await auditoriaDe(conversaA)
    expect(aud.some((a) => a.acao === 'atualizar' && a.usuario_id === colega.id)).toBe(true)
  })

  it('assumir de novo pela mesma pessoa: 200 sem mudar', async () => {
    const antes = await sql`select assumida_em from conversa where id = ${conversaA}`
    const r = await chamar(assumir, { token: colega.token, params: { id: conversaA } })
    expect(r.status).toBe(200)
    const depois = await sql`select assumida_em from conversa where id = ${conversaA}`
    expect(depois[0]!.assumida_em).toEqual(antes[0]!.assumida_em)
  })

  it('já assumida por outra pessoa: 409', async () => {
    const r = await chamar(assumir, { token: dono.token, params: { id: conversaA } })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('CONFLITO')
  })

  it('encaminhada pelo bot (humano sem dono) pode ser assumida', async () => {
    const c = await novaConversa(dono, 'Encaminhada', '5596991110003')
    await sql`update conversa set status = 'humano' where id = ${c.conversa}`
    const r = await chamar(assumir, { token: dono.token, params: { id: c.conversa } })
    expect(r.status).toBe(200)
    expect(r.body.assumidaPor).toBe(dono.id)
  })

  it('encerrada: 409', async () => {
    const c = await novaConversa(dono, 'Encerrada', '5596991110004')
    await sql`update conversa set status = 'encerrada', encerrada_em = now() where id = ${c.conversa}`
    const r = await chamar(assumir, { token: dono.token, params: { id: c.conversa } })
    expect(r.status).toBe(409)
  })
})

describe('módulo Atendimento inativo', () => {
  it('403 em todas as rotas', async () => {
    const sem = await cadastrar('sem-modulo-conversas')
    expect((await chamar(listar, { token: sem.token })).status).toBe(403)
    const r = await chamar(obter, { token: sem.token, params: { id: conversaA } })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('SEM_PERMISSAO')
  })
})
