import { BOAS_VINDAS, BPC, conversar } from '@crmcore/juridico'
import { describe, expect, it } from 'vitest'
import type { ConfigDemo } from '../src/config'
import { estadoInicial, reduzir, type Acao } from '../src/estado'
import { FIM_DA_SIMULACAO } from '../src/mensagens'

const CONFIG: ConfigDemo = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-02',
}

const ultimoDoBot = (e: ReturnType<typeof estadoInicial>) =>
  conversar(e.digitadas, CONFIG, e.horaInicio, FIM_DA_SIMULACAO)
    .baloes.filter((b) => b.autor === 'bot')
    .at(-1)?.texto

describe('voltar e recomeçar', () => {
  it('voltar apaga a última mensagem e o bot volta a perguntar o mesmo', () => {
    const acoes: Acao[] = [
      { tipo: 'enviar', texto: 'autismo', hora: '10:00' },
      { tipo: 'enviar', texto: 'sim', hora: '10:01' },
      { tipo: 'enviar', texto: '   ', hora: '10:01' },
      { tipo: 'voltar' },
    ]
    const e = acoes.reduce(reduzir, estadoInicial('09:59'))
    expect(e.digitadas).toEqual([{ texto: 'autismo', hora: '10:00' }])
    // Recepção de 21/12: "Certo, BPC!" e a 1ª pergunta vão no mesmo balão.
    expect(ultimoDoBot(e)).toBe(`${BOAS_VINDAS.bpc[0]} ${BPC.b1Mae[0]}`)
  })

  it('recomeçar zera a conversa', () => {
    const e = [
      { tipo: 'enviar', texto: 'autismo', hora: '10:00' } as const,
      { tipo: 'recomecar', hora: '11:00' } as const,
    ].reduce(reduzir, estadoInicial('09:59'))
    expect(e).toEqual(estadoInicial('11:00'))
  })

  it('mensagem depois do desfecho fala do menu da simulação', () => {
    const e = ['maternidade', '2', 'não', 'oi?'].reduce(
      (s, texto) => reduzir(s, { tipo: 'enviar', texto, hora: '10:00' }),
      estadoInicial('09:59'),
    )
    expect(ultimoDoBot(e)).toBe(FIM_DA_SIMULACAO.encerrada[0])
  })
})
