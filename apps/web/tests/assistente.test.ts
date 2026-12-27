import { describe, expect, it } from 'vitest'
import {
  escolher,
  interpretar,
  lerData,
  lerHora,
  type Contexto,
} from '@/lib/assistente/interpretar'

// Domingo, 27/12/2026.
const CTX: Contexto = {
  hoje: '2026-12-27',
  etapas: [
    'Triagem pelo bot',
    'Com a equipe',
    'Qualificado',
    'Reunião agendada',
    'Contrato enviado',
    'Contrato assinado',
    'Desqualificado',
    'Não fechou',
  ],
  beneficios: ['Salário-maternidade', 'BPC/LOAS', 'Planejamento'],
  motivos: [
    'Desqualificado pela triagem',
    'Não respondeu',
    'Escolheu outro escritório',
    'Desistiu',
    'Outro',
  ],
}
const i = (t: string) => interpretar(t, CTX)

describe('datas e horas', () => {
  it('datas por extenso e numéricas', () => {
    const d = (t: string) => lerData(t, CTX.hoje)?.valor
    expect(d('dia 03/01/2027')).toBe('2027-01-03')
    expect(d('em 03/01')).toBe('2027-01-03')
    expect(d('28/12')).toBe('2026-12-28')
    expect(d('amanhã')).toBe('2026-12-28')
    expect(d('depois de amanhã')).toBe('2026-12-29')
    expect(d('hoje')).toBe('2026-12-27')
    expect(d('segunda')).toBe('2026-12-28')
    expect(d('na sexta-feira')).toBe('2027-01-01')
    expect(d('domingo')).toBe('2027-01-03')
    expect(d('dia 30')).toBe('2026-12-30')
    expect(d('dia 3')).toBe('2027-01-03')
    expect(d('daqui a 2 semanas')).toBe('2027-01-10')
    expect(d('semana que vem')).toBe('2027-01-03')
    expect(d('31/02')).toBeUndefined()
    expect(d('sem data aqui')).toBeUndefined()
  })

  it('tira a data do texto', () => {
    expect(lerData('reabordar a Maria dia 03/01/2027', CTX.hoje)?.resto).toBe('reabordar a Maria')
    expect(lerData('ligar amanhã pro João', CTX.hoje)?.resto).toBe('ligar pro João')
  })

  it('horas', () => {
    expect(lerHora('às 14h')?.valor).toBe('14:00')
    expect(lerHora('14h30')?.valor).toBe('14:30')
    expect(lerHora('9:30')?.valor).toBe('09:30')
    expect(lerHora('as 9')?.valor).toBe('09:00')
    expect(lerHora('14 horas')?.valor).toBe('14:00')
    expect(lerHora('ligar pro João às 14h')?.resto).toBe('ligar pro João')
    expect(lerHora('dia 3')).toBeNull()
    expect(lerHora('25h')).toBeNull()
  })

  it('escolhe da lista sem acento e por começo', () => {
    expect(escolher('qualificado', CTX.etapas)).toBe('Qualificado')
    expect(escolher('reuniao', CTX.etapas)).toBe('Reunião agendada')
    expect(escolher('bpc', CTX.beneficios)).toBe('BPC/LOAS')
    expect(escolher('nao respondeu', CTX.motivos)).toBe('Não respondeu')
    expect(escolher('xyz', CTX.etapas)).toBeNull()
  })
})

describe('tarefa', () => {
  it('exemplo do dono: cliente explícito, título e data sem hora (dia inteiro)', () => {
    expect(
      i('bot, pegue o cliente Maria Souza e coloque uma tarefa para reabordar dia 03/01/2027'),
    ).toEqual({
      tipo: 'tarefa',
      titulo: 'Reabordar',
      cliente: 'Maria Souza',
      data: '2027-01-03',
      hora: null,
    })
  })

  it('cliente no fim da frase', () => {
    expect(i('coloque uma tarefa para reabordar a Maria dia 03/01/2027')).toEqual({
      tipo: 'tarefa',
      titulo: 'Reabordar',
      cliente: 'Maria',
      data: '2027-01-03',
      hora: null,
    })
    expect(i('lembrar de ligar pro João amanhã às 14h')).toEqual({
      tipo: 'tarefa',
      titulo: 'Ligar',
      cliente: 'João',
      data: '2026-12-28',
      hora: '14:00',
    })
    expect(i('crie tarefa pedir laudo atualizado da Carla Mendes segunda')).toMatchObject({
      titulo: 'Pedir laudo atualizado',
      cliente: 'Carla Mendes',
      data: '2026-12-28',
    })
  })

  it('nome em minúscula e tarefa sem cliente nem data', () => {
    expect(i('lembre de reabordar a maria souza')).toMatchObject({
      titulo: 'Reabordar',
      cliente: 'maria souza',
    })
    expect(i('tarefa: revisar contratos')).toEqual({
      tipo: 'tarefa',
      titulo: 'Revisar contratos',
      cliente: null,
      data: null,
      hora: null,
    })
  })
})

describe('ações no atendimento', () => {
  it('mover de etapa', () => {
    expect(i('mova a Maria Souza para Qualificado')).toEqual({
      tipo: 'mover',
      cliente: 'Maria Souza',
      etapa: 'Qualificado',
    })
    expect(i('passa o João pra reunião')).toEqual({
      tipo: 'mover',
      cliente: 'João',
      etapa: 'Reunião agendada',
    })
    expect(i('leve a Ana para contrato assinado')).toMatchObject({ etapa: 'Contrato assinado' })
  })

  it('desqualificar com motivo da lista, motivo livre ou sem motivo', () => {
    expect(i('desqualificar o Paulo, não respondeu')).toEqual({
      tipo: 'desqualificar',
      cliente: 'Paulo',
      motivo: 'Não respondeu',
    })
    expect(i('desqualifica a Rita porque mora fora do estado')).toEqual({
      tipo: 'desqualificar',
      cliente: 'Rita',
      motivo: 'Outro: mora fora do estado',
    })
    expect(i('desqualificar Carla Mendes')).toEqual({
      tipo: 'desqualificar',
      cliente: 'Carla Mendes',
      motivo: 'Outro',
    })
  })

  it('anotar', () => {
    expect(i('anota na Carla: mandou o laudo hoje')).toEqual({
      tipo: 'nota',
      cliente: 'Carla',
      texto: 'mandou o laudo hoje',
    })
  })
})

describe('consultas', () => {
  it('agenda, tarefas, leads, conversas, publicações, processo, ajuda', () => {
    expect(i('agenda de amanhã')).toEqual({ tipo: 'agenda', data: '2026-12-28' })
    expect(i('reuniões de segunda')).toEqual({ tipo: 'agenda', data: '2026-12-28' })
    expect(i('minha agenda')).toEqual({ tipo: 'agenda', data: '2026-12-27' })
    expect(i('minhas tarefas de hoje')).toEqual({ tipo: 'tarefas', filtro: 'hoje' })
    expect(i('tarefas atrasadas')).toEqual({ tipo: 'tarefas', filtro: 'atrasadas' })
    expect(i('quantos leads essa semana?')).toEqual({
      tipo: 'leads',
      periodo: 'semana',
      beneficio: null,
    })
    expect(i('leads de BPC no mês')).toEqual({
      tipo: 'leads',
      periodo: 'mes',
      beneficio: 'BPC/LOAS',
    })
    expect(i('quem está esperando resposta?')).toEqual({ tipo: 'conversas' })
    expect(i('tem publicação nova?')).toEqual({ tipo: 'publicacoes' })
    expect(i('como está o processo da Ana?')).toEqual({ tipo: 'processo', cliente: 'Ana' })
    expect(i('o que você faz?')).toEqual({ tipo: 'ajuda' })
  })

  it('abrir ficha e nome sozinho', () => {
    expect(i('abre a ficha da Ana Ribeiro')).toEqual({ tipo: 'abrir', cliente: 'Ana Ribeiro' })
    expect(i('Maria Souza')).toEqual({ tipo: 'abrir', cliente: 'Maria Souza' })
  })

  it('o que não entende', () => {
    expect(i('')).toEqual({ tipo: 'desconhecido' })
    expect(i('qual o sentido da vida, do universo e de tudo mais? 42')).toEqual({
      tipo: 'desconhecido',
    })
  })
})
