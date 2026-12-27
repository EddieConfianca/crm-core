import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { GET as obter, PATCH as atualizar } from '@/app/api/v1/processos/[id]/route'
import { GET as listar, POST as criar } from '@/app/api/v1/processos/route'
import { clienteServico } from '@/lib/api/supabase-servico'
import { sincronizarDatajud } from '@/lib/processos/sincronizar'
import { cadastrar, chamar, limpar, sql, type Usuario } from './apoio'

// Processos (E13): cadastro pelo número, andamento pelo DataJud (API falsa) e leitura.

let dono: Usuario
let outro: Usuario
let contatoId: string
let negocioId: string
let processoId: string
const db = clienteServico()
const silencioso = { info: () => {}, error: () => {} }
const NUM = '1009876-22.2026.4.01.3200'
const NUM_DIGITOS = '10098762220264013200'

/** DataJud falso: responde para o nosso número; conta as chamadas. */
function datajud(movimentos: { nome: string; dataHora: string }[]) {
  const chamadas: string[] = []
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    chamadas.push(String(url))
    const corpo = JSON.parse(String(init?.body)) as { query: { match: { numeroProcesso: string } } }
    const nosso = corpo.query.match.numeroProcesso === NUM_DIGITOS
    return new Response(
      JSON.stringify({
        hits: {
          hits: nosso
            ? [
                {
                  _source: {
                    classe: { nome: 'Procedimento do Juizado Especial Cível' },
                    orgaoJulgador: { nome: 'JEF de Manaus' },
                    assuntos: [{ nome: 'Benefício Assistencial' }],
                    dataAjuizamento: '20260904000000',
                    dataHoraUltimaAtualizacao: '2026-12-18T10:00:00Z',
                    movimentos,
                  },
                },
              ]
            : [],
        },
      }),
      { status: 200 },
    )
  }) as typeof fetch
  return { f, chamadas }
}

beforeAll(async () => {
  dono = await cadastrar('dono-proc')
  outro = await cadastrar('outro-proc')
  await sql`
    insert into usuario (id, conta_id, nome, email, papel)
    values (${randomUUID()}, ${dono.contaId}, 'Bot', ${`bot-proc-${randomUUID().slice(0, 6)}@sistema.local`}, 'membro')
  `
  contatoId = (await chamar(criarContato, { token: dono.token, body: { nome: 'Cliente Proc' } }))
    .body.id
  negocioId = (await chamar(criarNegocio, { token: dono.token, body: { contatoId } })).body.id
})
afterAll(limpar)

describe('cadastro', () => {
  it('número fora do padrão é 400; válido cria com tribunal e cliente do atendimento', async () => {
    const r1 = await chamar(criar, { token: dono.token, body: { numero: '123', negocioId } })
    expect(r1.status).toBe(400)
    const r2 = await chamar(criar, { token: dono.token, body: { numero: NUM, negocioId } })
    expect(r2.status).toBe(201)
    expect(r2.body).toMatchObject({
      numero: NUM_DIGITOS,
      tribunal: 'TRF1',
      contato: { id: contatoId },
      negocio: { id: negocioId },
    })
    processoId = r2.body.id
  })

  it('o mesmo número de novo é 409; outra conta pode ter o seu', async () => {
    const r = await chamar(criar, { token: dono.token, body: { numero: NUM } })
    expect(r.status).toBe(409)
    const o = await chamar(criar, { token: outro.token, body: { numero: NUM } })
    expect(o.status).toBe(201)
  })

  it('atendimento de outra conta é 404', async () => {
    const r = await chamar(criar, {
      token: outro.token,
      body: { numero: '0601234-11.2026.8.04.0001', negocioId },
    })
    expect(r.status).toBe(404)
  })
})

describe('andamento pelo DataJud', () => {
  it('sem chave não consulta nada', async () => {
    const { f, chamadas } = datajud([])
    await sincronizarDatajud(db, { chave: null, buscar: f, log: silencioso })
    expect(chamadas).toHaveLength(0)
  })

  it('grava movimentos e metadados; a página do processo mostra tudo', async () => {
    const { f } = datajud([
      { nome: 'Distribuição', dataHora: '2026-09-04T08:00:00Z' },
      { nome: 'Sentença', dataHora: '2026-12-18T09:00:00Z' },
    ])
    await sincronizarDatajud(db, { chave: 'CHAVE-TESTE', buscar: f, log: silencioso })
    const r = await chamar(obter, { token: dono.token, params: { id: processoId } })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({
      classe: 'Procedimento do Juizado Especial Cível',
      orgao: 'JEF de Manaus',
      assunto: 'Benefício Assistencial',
      dataAjuizamento: '2026-09-04',
      ultimoErroConsulta: null,
    })
    expect(r.body.consultadoEm).not.toBeNull()
    expect(r.body.movimentacoes.map((m: { nome: string }) => m.nome)).toEqual([
      'Sentença',
      'Distribuição',
    ])
    expect(r.body.publicacoes).toEqual([])
  })

  it('"Atualizar agora" traz só o que é novo', async () => {
    const p = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      params: { id: processoId },
      body: { consultarAgora: true },
    })
    expect(p.body.consultarAgora).toBe(true)
    const { f } = datajud([
      { nome: 'Distribuição', dataHora: '2026-09-04T08:00:00Z' },
      { nome: 'Sentença', dataHora: '2026-12-18T09:00:00Z' },
      { nome: 'Trânsito em julgado', dataHora: '2027-02-10T09:00:00Z' },
    ])
    await sincronizarDatajud(db, { chave: 'CHAVE-TESTE', buscar: f, log: silencioso })
    const r = await chamar(obter, { token: dono.token, params: { id: processoId } })
    expect(r.body.movimentacoes).toHaveLength(3)
    expect(r.body.consultarAgora).toBe(false)
  })

  it('a lista da ficha traz a última movimentação', async () => {
    const r = await chamar(listar, { token: dono.token, query: { contatoId } })
    expect(r.body.data).toHaveLength(1)
    expect(r.body.data[0].ultimaMovimentacao).toMatchObject({ nome: 'Trânsito em julgado' })
    expect(typeof r.body.datajudConfigurado).toBe('boolean')
  })

  it('outra conta não vê o processo (404)', async () => {
    const r = await chamar(obter, { token: outro.token, params: { id: processoId } })
    expect(r.status).toBe(404)
  })
})
