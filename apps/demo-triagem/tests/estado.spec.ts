import { describe, expect, it } from 'vitest'
import type { ConfigDemo } from '../src/config'
import { ESTADO_INICIAL, ler, reduzir, type Acao, type Estado } from '../src/estado'

const CONFIG: ConfigDemo = { salarioMinimo: 162_100, hoje: '2026-12-02' }

function rodar(...acoes: Acao[]): Estado {
  return acoes.reduce(reduzir, ESTADO_INICIAL)
}

function leitura(estado: Estado) {
  if (estado.tela !== 'conversa') throw new Error('esperava conversa')
  return ler(estado, CONFIG)
}

function respostasMaternidade(estado: Estado) {
  const l = leitura(estado)
  if (l.fluxo !== 'maternidade') throw new Error('esperava maternidade')
  return l.respostas
}

const mat = (entrada: Extract<Acao, { tipo: 'responderMaternidade' }>['entrada']): Acao => ({
  tipo: 'responderMaternidade',
  entrada,
})
const bpc = (entrada: Extract<Acao, { tipo: 'responderBpc' }>['entrada']): Acao => ({
  tipo: 'responderBpc',
  entrada,
})

describe('maternidade, ramo gestante: data estimada e período de graça', () => {
  const acoes: Acao[] = [
    { tipo: 'mensagemLivre', texto: 'Oi, estou grávida e fui demitida' },
    mat({ campo: 'situacao', valor: 'gestante' }),
    { tipo: 'naoSabeDataParto' },
    { tipo: 'naoSabeDataParto' },
    mat({ campo: 'mesesGestacao', valor: 4 }),
    mat({ campo: 'jaTrabalhouCarteira', valor: true }),
    mat({ campo: 'demissao', valor: { tipo: 'data', data: '2026-03-10' } }),
  ]

  it('segue M1 → M2 → M2 de novo → M2a → M3 → M4 e marca reunião', () => {
    const l = leitura(rodar(...acoes))
    expect(l.fluxo).toBe('maternidade')
    expect(l.turnos.map((t) => t.passo)).toEqual(['M1', 'M2', 'M2', 'M2a', 'M3', 'M4'])
    expect(l.turnos[2]?.repetida).toBe(true)
    expect(respostasMaternidade(rodar(...acoes)).dataPrevistaParto).toBe('nao_sabe')
    expect(l.resultado).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: ['reabordar_data_estimada'],
    })
  })

  it('cada passo intermediário vem do motor', () => {
    const passos = acoes.map((_, i) => leitura(rodar(...acoes.slice(0, i + 1))).passo)
    expect(passos).toEqual(['M1', 'M2', 'M2', 'M2a', 'M3', 'M4', 'M4'])
  })
})

describe('maternidade, ramo nascido', () => {
  it('M5 → M5a → M6 não → M6a nenhuma: reunião com tag m6a_nenhuma', () => {
    const l = leitura(
      rodar(
        { tipo: 'escolherFluxo', fluxo: 'maternidade' },
        mat({ campo: 'situacao', valor: 'nascido' }),
        mat({ campo: 'filhoAte5Anos', valor: true }),
        mat({ campo: 'dataNascimento', valor: '2026-05-20' }),
        mat({ campo: 'jaTrabalhouCarteira', valor: false }),
        mat({ campo: 'atividadeSemCarteira', valor: 'nenhuma' }),
      ),
    )
    expect(l.turnos.map((t) => t.passo)).toEqual(['M1', 'M5', 'M5a', 'M6', 'M6a'])
    expect(l.resultado).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'sem_carteira_atividade_propria',
      tags: ['m6a_nenhuma'],
    })
  })

  it('PG na faixa de 24 meses pergunta seguro-desemprego e anos de carteira', () => {
    const base: Acao[] = [
      { tipo: 'escolherFluxo', fluxo: 'maternidade' },
      mat({ campo: 'situacao', valor: 'nascido' }),
      mat({ campo: 'filhoAte5Anos', valor: true }),
      mat({ campo: 'dataNascimento', valor: '2026-06-01' }),
      mat({ campo: 'jaTrabalhouCarteira', valor: true }),
      mat({ campo: 'demissao', valor: { tipo: 'data', data: '2024-12-01' } }),
    ]
    expect(leitura(rodar(...base)).resultado).toEqual({
      tipo: 'pergunta',
      campo: 'recebeuSeguroDesemprego',
    })
    const l = leitura(
      rodar(
        ...base,
        mat({ campo: 'recebeuSeguroDesemprego', valor: false }),
        mat({ campo: 'anosCarteira', valor: 3 }),
      ),
    )
    expect(l.turnos.map((t) => t.passo)).toEqual(['M1', 'M5', 'M5a', 'M6', 'M7', 'PG', 'PG'])
    expect(l.resultado).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
    })
  })
})

describe('BPC/LOAS criança autista', () => {
  const ate_b3: Acao[] = [
    { tipo: 'mensagemLivre', texto: 'Meu filho é AUTISTA, quero saber do benefício' },
    bpc({ campo: 'familia', valor: ['pai_mae', 'pai_mae', 'irmao_solteiro'] }),
    bpc({ campo: 'rendaFamiliar', valor: 'nao_sabe' }),
    bpc({
      campo: 'rendaPorPartes',
      valor: {
        tipo: 'estimada',
        parcelas: [
          { origem: 'trabalho', valor: 100_000 },
          { origem: 'beneficio', valor: 60_000 },
        ],
      },
    }),
    bpc({ campo: 'recebeBolsaFamilia', valor: true }),
  ]

  it('B1 → B2 não sabe → B2a → B3 → B4 sem laudo: desqualificado com retorno em 60 dias', () => {
    const l = leitura(rodar(...ate_b3, bpc({ campo: 'temLaudo', valor: false })))
    expect(l.fluxo).toBe('bpc')
    expect(l.turnos.map((t) => t.passo)).toEqual(['B1', 'B2', 'B2a', 'B3', 'B4'])
    expect(l.resultado).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_laudo',
      tags: ['bpc_bolsa_familia'],
      retornoEmDias: 60,
    })
  })

  it('com laudo: marcar reunião', () => {
    const l = leitura(rodar(...ate_b3, bpc({ campo: 'temLaudo', valor: true })))
    expect(l.resultado).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('renda acima de 1/4 do salário mínimo por pessoa encerra antes do B4', () => {
    const l = leitura(
      rodar(
        { tipo: 'escolherFluxo', fluxo: 'bpc' },
        bpc({ campo: 'familia', valor: ['pai_mae'] }),
        bpc({ campo: 'rendaFamiliar', valor: 81_051 }),
        bpc({ campo: 'recebeBolsaFamilia', valor: false }),
      ),
    )
    expect(l.resultado).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })
})

describe('voltar e recomeçar', () => {
  it('voltar desfaz a última resposta e o motor pede de novo o mesmo campo', () => {
    const e = rodar(
      { tipo: 'escolherFluxo', fluxo: 'bpc' },
      bpc({ campo: 'familia', valor: [] }),
      bpc({ campo: 'rendaFamiliar', valor: 0 }),
      { tipo: 'voltar' },
    )
    expect(leitura(e).resultado).toEqual({ tipo: 'pergunta', campo: 'rendaFamiliar' })
  })

  it('voltar desfaz também a repetição do M2', () => {
    const e = rodar(
      { tipo: 'escolherFluxo', fluxo: 'maternidade' },
      mat({ campo: 'situacao', valor: 'gestante' }),
      { tipo: 'naoSabeDataParto' },
      { tipo: 'voltar' },
      { tipo: 'naoSabeDataParto' },
    )
    expect(respostasMaternidade(e).dataPrevistaParto).toBeUndefined()
  })

  it('voltar sem respostas volta para a tela inicial', () => {
    expect(rodar({ tipo: 'escolherFluxo', fluxo: 'bpc' }, { tipo: 'voltar' })).toBe(ESTADO_INICIAL)
  })

  it('recomeçar zera tudo', () => {
    const e = rodar(
      { tipo: 'escolherFluxo', fluxo: 'maternidade' },
      mat({ campo: 'situacao', valor: 'nascido' }),
      { tipo: 'recomecar' },
    )
    expect(e).toEqual(ESTADO_INICIAL)
  })

  it('mensagem sem palavra-chave fica na tela inicial', () => {
    expect(rodar({ tipo: 'mensagemLivre', texto: 'bom dia' })).toEqual({
      tela: 'inicio',
      naoEntendidas: ['bom dia'],
    })
  })
})
