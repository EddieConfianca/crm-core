import { describe, expect, it } from 'vitest'
import {
  conversaPorCliente,
  duracao,
  leadsDaSemana,
  montarCartao,
  quandoCurto,
  quandoReuniao,
  type AtendimentoJornada,
  type ConversaJornada,
} from '@/lib/jornada'

const FUSO = 'America/Sao_Paulo'
// Sexta, 18/12/2026, 15:20 em São Paulo.
const AGORA = new Date('2026-12-18T18:20:00Z')
const antes = (min: number) => new Date(AGORA.getTime() - min * 60_000).toISOString()

const ATEND: AtendimentoJornada = {
  status: 'aberto',
  valor: null,
  motivoPerda: null,
  criadoEm: antes(600),
  atualizadoEm: antes(30),
}

const CONV: ConversaJornada = {
  contatoId: 'c1',
  canal: 'whatsapp',
  status: 'bot',
  ultimaEm: antes(5),
  ultimaAutor: 'bot',
  ultimaDoClienteEm: antes(60),
  reuniaoEm: null,
}

describe('duracao e quandoCurto', () => {
  it('durações curtas', () => {
    expect(duracao(antes(0.5), AGORA)).toBe('agora')
    expect(duracao(antes(12), AGORA)).toBe('12 min')
    expect(duracao(antes(125), AGORA)).toBe('2 h')
    expect(duracao(antes(60 * 50), AGORA)).toBe('2 d')
  })

  it('quando: minutos, hora do dia, ontem, dia da semana e data', () => {
    expect(quandoCurto(antes(12), AGORA, FUSO)).toBe('12 min')
    expect(quandoCurto('2026-12-18T12:12:00Z', AGORA, FUSO)).toBe('09:12')
    expect(quandoCurto('2026-12-17T20:00:00Z', AGORA, FUSO)).toBe('ontem')
    expect(quandoCurto('2026-12-16T13:00:00Z', AGORA, FUSO)).toBe('qua')
    expect(quandoCurto('2026-12-01T13:00:00Z', AGORA, FUSO)).toBe('01/12')
  })

  it('reunião: hoje, amanhã, dia da semana e data', () => {
    expect(quandoReuniao('2026-12-18T19:00:00Z', AGORA, FUSO)).toBe('hoje 16h')
    expect(quandoReuniao('2026-12-19T17:30:00Z', AGORA, FUSO)).toBe('amanhã 14h30')
    expect(quandoReuniao('2026-12-21T17:00:00Z', AGORA, FUSO)).toBe('seg 14h')
    expect(quandoReuniao('2027-01-16T13:00:00Z', AGORA, FUSO)).toBe('16/01 10h')
  })
})

describe('montarCartao', () => {
  const nota = (a: Partial<AtendimentoJornada>, c: Partial<ConversaJornada> | null) =>
    montarCartao({ ...ATEND, ...a }, c ? { ...CONV, ...c } : null, AGORA, FUSO).nota

  it('ganho mostra o valor; perdido mostra o motivo', () => {
    expect(nota({ status: 'ganho', valor: 2000 }, {})).toBe('Assinado · R$ 2.000')
    expect(nota({ status: 'ganho' }, {})).toBe('Assinado')
    expect(nota({ status: 'perdido', motivoPerda: 'Desistiu' }, {})).toBe('Desistiu')
    expect(nota({ status: 'perdido' }, null)).toBe('Fora do funil')
  })

  it('reunião marcada vem antes do resto; reunião hoje fica em destaque', () => {
    const c = montarCartao(ATEND, { ...CONV, reuniaoEm: '2026-12-18T19:00:00Z' }, AGORA, FUSO)
    expect(c).toMatchObject({ nota: 'Reunião hoje 16h', destaque: true })
    const seg = montarCartao(ATEND, { ...CONV, reuniaoEm: '2026-12-21T17:00:00Z' }, AGORA, FUSO)
    expect(seg).toMatchObject({ nota: 'Reunião seg 14h', destaque: false })
  })

  it('reunião que já passou há mais de 1 h não conta', () => {
    expect(nota({}, { reuniaoEm: antes(120) })).toBe('Com a Deyzi · respondeu há 1 h')
  })

  it('situações da conversa', () => {
    expect(nota({}, null)).toBe('Sem conversa ainda')
    expect(nota({}, { status: 'encerrada' })).toBe('Conversa encerrada')
    expect(nota({}, { ultimaDoClienteEm: null })).toBe('Ainda sem resposta')
    expect(nota({}, {})).toBe('Com a Deyzi · respondeu há 1 h')
    expect(nota({}, { status: 'humano', ultimaAutor: 'cliente', ultimaEm: antes(20) })).toBe(
      'Espera a equipe · 20 min',
    )
    expect(nota({}, { status: 'humano', ultimaAutor: 'humano' })).toBe('Com a equipe')
  })

  it('rede e "quando" vêm da conversa; sem conversa, da última atividade', () => {
    const c = montarCartao(ATEND, { ...CONV, canal: 'instagram' }, AGORA, FUSO)
    expect(c).toMatchObject({ canal: 'instagram', quando: '1 h' })
    expect(montarCartao(ATEND, null, AGORA, FUSO)).toMatchObject({ canal: null, quando: '30 min' })
  })
})

describe('conversaPorCliente e leadsDaSemana', () => {
  it('prefere a conversa aberta; entre iguais, a mais recente', () => {
    const m = conversaPorCliente([
      { ...CONV, ultimaEm: antes(1), status: 'encerrada', canal: 'facebook' },
      { ...CONV, ultimaEm: antes(90), canal: 'instagram' },
      { ...CONV, ultimaEm: antes(10), canal: 'whatsapp' },
      { ...CONV, contatoId: 'c2', ultimaEm: antes(5), status: 'encerrada' },
    ])
    expect(m.get('c1')?.canal).toBe('whatsapp')
    expect(m.get('c2')?.status).toBe('encerrada')
  })

  it('conta os atendimentos dos últimos 7 dias', () => {
    expect(leadsDaSemana([{ criadoEm: antes(60) }, { criadoEm: antes(60 * 24 * 8) }], AGORA)).toBe(
      1,
    )
  })
})
