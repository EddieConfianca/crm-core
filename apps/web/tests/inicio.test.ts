import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as resumo } from '@/app/api/v1/inicio/resumo/route'
import { diaLocal, montarResumo, ultimosDias, ultimosMeses } from '@/lib/api/recursos/inicio'
import { cadastrar, chamar, limpar, pipelinePadrao, sql, type Usuario } from './apoio'

// GET /inicio/resumo: números do Início (visual grafite + violeta, 18/12).
const FUSO = 'America/Sao_Paulo'
// 18/12/2026 15:00 em São Paulo.
const AGORA = Date.parse('2026-12-18T18:00:00Z')

describe('datas do resumo', () => {
  it('dia e meses locais no fuso da conta', () => {
    expect(diaLocal('2026-12-18T02:30:00Z', FUSO)).toBe('2026-12-17')
    expect(ultimosDias(3, FUSO, AGORA)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18'])
    expect(ultimosMeses(3, FUSO, Date.parse('2027-01-10T12:00:00Z'))).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ])
  })
})

describe('montarResumo', () => {
  it('conta leads por dia, etapas, triagem e contratos por mês', () => {
    const r = montarResumo(
      {
        contatos: [
          { criado_em: '2026-12-18T13:00:00Z' },
          { criado_em: '2026-12-18T14:00:00Z' },
          { criado_em: '2026-12-15T14:00:00Z' },
          { criado_em: '2026-12-08T14:00:00Z' },
        ],
        triagens: [
          {
            desfecho: 'reuniao',
            criado_em: '2026-12-18T13:00:00Z',
            concluida_em: '2026-12-18T13:04:00Z',
          },
          {
            desfecho: 'desqualificado',
            criado_em: '2026-12-17T13:00:00Z',
            concluida_em: '2026-12-17T13:06:00Z',
          },
          { desfecho: 'em_andamento', criado_em: '2026-12-18T15:00:00Z', concluida_em: null },
          { desfecho: 'humano', criado_em: '2026-12-01T13:00:00Z', concluida_em: null },
        ],
        ganhos: [
          { atualizado_em: '2026-12-10T13:00:00Z' },
          { atualizado_em: '2026-11-03T13:00:00Z' },
        ],
      },
      FUSO,
      AGORA,
    )
    expect(r.leads.total).toBe(3)
    expect(r.leads.anterior).toBe(1)
    expect(r.leads.porDia.at(-1)).toEqual({ dia: '2026-12-18', total: 2 })
    expect(r.leads.porDia).toHaveLength(7)
    expect(r.leads.etapas).toEqual({ emTriagem: 1, reuniao: 1, equipe: 0, fora: 1 })
    expect(r.triagem).toEqual({ total: 4, concluidas: 2, percentual: 50, minutosMedio: 5 })
    expect(r.contratos.mesAtual).toBe(1)
    expect(r.contratos.mesAnterior).toBe(1)
    expect(r.contratos.porMes.map((m) => m.mes)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ])
  })

  it('sem dados: zeros e percentual nulo', () => {
    const r = montarResumo({ contatos: [], triagens: [], ganhos: [] }, FUSO, AGORA)
    expect(r.leads.total).toBe(0)
    expect(r.triagem.percentual).toBeNull()
    expect(r.contratos.mesAtual).toBe(0)
  })
})

describe('GET /inicio/resumo', () => {
  let dono: Usuario
  let outra: Usuario

  beforeAll(async () => {
    dono = await cadastrar('dona-inicio')
    outra = await cadastrar('outra-inicio')
    const [c] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome, origem) values (${dono.contaId}, 'Lead Hoje', 'whatsapp')
      returning id
    `
    const [cv] = await sql<{ id: string }[]>`
      insert into conversa (conta_id, contato_id, numero_whatsapp, instancia, status)
      values (${dono.contaId}, ${c!.id}, '5596991118888', 'teste', 'bot') returning id
    `
    await sql`
      insert into triagem (conta_id, conversa_id, contato_id, roteiro, versao_regras, etapa_atual, desfecho, concluida_em)
      values (${dono.contaId}, ${cv!.id}, ${c!.id}, 'planejamento', '0.6.0', 'P3', 'reuniao', now())
    `
    const p = await pipelinePadrao(dono)
    const ganha = p.etapas.find((e) => e.tipo === 'ganha') ?? p.etapas.at(-1)!
    await sql`
      insert into negocio (conta_id, contato_id, pipeline_id, etapa_id, status)
      values (${dono.contaId}, ${c!.id}, ${p.id}, ${ganha.id}, 'ganho')
    `
  })
  afterAll(limpar)

  it('devolve os números da própria conta', async () => {
    const r = await chamar(resumo, { token: dono.token })
    expect(r.status).toBe(200)
    expect(r.body.leads.total).toBe(1)
    expect(r.body.leads.etapas.reuniao).toBe(1)
    expect(r.body.triagem).toMatchObject({ total: 1, concluidas: 1, percentual: 100 })
    expect(r.body.contratos.mesAtual).toBe(1)
  })

  it('outra conta não vê nada da primeira', async () => {
    const r = await chamar(resumo, { token: outra.token })
    expect(r.status).toBe(200)
    expect(r.body.leads.total).toBe(0)
    expect(r.body.triagem.total).toBe(0)
    expect(r.body.contratos.mesAtual).toBe(0)
  })

  it('sem sessão: 401', async () => {
    expect((await chamar(resumo)).status).toBe(401)
  })
})
