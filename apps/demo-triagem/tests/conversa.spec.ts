import { describe, expect, it } from 'vitest'
import type { ConfigDemo } from '../src/config'
import { conversar, type Conversa } from '../src/conversa'
import { estadoInicial, reduzir, type Acao } from '../src/estado'
import { BPC, MATERNIDADE, NAO_ENTENDI } from '../src/mensagens'

const CONFIG: ConfigDemo = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-02',
}

/** Conversa inteira digitando os textos na ordem. */
function digitar(...textos: string[]): Conversa {
  return conversar(
    textos.map((texto) => ({ texto, hora: '10:00' })),
    CONFIG,
    '09:59',
  )
}

const doBot = (c: Conversa) => c.baloes.filter((b) => b.autor === 'bot').map((b) => b.texto)
const ultimoDoBot = (c: Conversa) => doBot(c).at(-1)

function resultado(c: Conversa) {
  if (!c.leitura) throw new Error('fluxo não escolhido')
  return c.leitura.resultado
}

function respostas(c: Conversa) {
  if (!c.leitura) throw new Error('fluxo não escolhido')
  return c.leitura.respostas
}

describe('início', () => {
  it('cumprimenta, avisa sobre privacidade e pergunta como ajudar', () => {
    const c = digitar()
    expect(doBot(c)).toHaveLength(3)
    expect(doBot(c)[0]).toContain('Escritório Teste')
    expect(doBot(c)[1]).toContain('LGPD')
    expect(c.leitura).toBeNull()
    expect(c.passo).toBe('B0')
  })

  it('mensagem sem palavra-chave leva às opções numeradas; número fora da lista pede de novo', () => {
    const c = digitar('Bom dia', '5')
    expect(c.leitura).toBeNull()
    expect(ultimoDoBot(c)).toContain('1 - salário-maternidade')
    expect(digitar('Bom dia', '5', '1').leitura?.fluxo).toBe('maternidade')
    expect(digitar('Bom dia', 'é sobre meu filho autista').leitura?.fluxo).toBe('bpc')
  })
})

describe('salário-maternidade, ramo gestante', () => {
  it('"não sei" duas vezes no M2, meses por extenso e demissão em formato curto: reunião', () => {
    const c = digitar(
      'Oi, tô grávida e fui mandada embora',
      '1',
      'não sei',
      'não sei',
      'quatro meses',
      'sim, trabalhei',
      '10/3/26',
    )
    expect(respostas(c)).toEqual({
      situacao: 'gestante',
      dataPrevistaParto: 'nao_sabe',
      mesesGestacao: 4,
      jaTrabalhouCarteira: true,
      demissao: { tipo: 'data', data: '2026-03-10' },
    })
    expect(resultado(c)).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: ['reabordar_data_estimada'],
    })
    expect(doBot(c)).toEqual(expect.arrayContaining([...MATERNIDADE.dataPrevistaPartoRepetida]))
    expect(ultimoDoBot(c)).toContain('advogado marcar um horário')
    expect(c.encerrada).toBe(true)
    expect(c.passo).toBe('M4')
  })

  it('parto em data passada e meses fora da faixa pedem de novo, sem travar', () => {
    const c = digitar('grávida', 'estou grávida', '01/01/2026', 'não sei', 'não sei', '12', '3')
    expect(doBot(c)).toEqual(
      expect.arrayContaining([...NAO_ENTENDI.partoPassado, ...NAO_ENTENDI.meses]),
    )
    expect(respostas(c)).toMatchObject({ mesesGestacao: 3 })
    expect(c.passo).toBe('M3')
  })

  it('M4 por número: ainda trabalha de carteira → orientar empresa', () => {
    const c = digitar('maternidade', '1', '20/05/2027', 'sim', '1')
    expect(resultado(c)).toMatchObject({ desfecho: 'orientar_empresa' })
  })

  it.each(['era sem registro', 'não lembro'])('M4 "%s" → encaminhar a humano', (texto) => {
    const c = digitar('maternidade', 'grávida', '20/05/2027', 's', texto)
    expect(resultado(c)).toMatchObject({
      desfecho: 'encaminhar_humano',
      motivo: 'gestante_sem_data_demissao',
    })
    expect(ultimoDoBot(c)).toContain('equipe vai continuar com você')
  })

  it('M3 não: reunião (guia do INSS)', () => {
    const c = digitar('maternidade', 'grávida', '20/05/2027', 'nunca trabalhei de carteira')
    expect(resultado(c)).toMatchObject({ motivo: 'sem_carteira_guia_inss' })
  })
})

describe('salário-maternidade, ramo nascido', () => {
  it('respostas mal formatadas e data só com mês: reunião com tag m6a_nenhuma', () => {
    const c = digitar(
      'quero saber do salário maternidade',
      'meu filho já nasceu',
      'talvez',
      'sim',
      '31/02/2026',
      '15/12/2026',
      'maio de 2026',
      'nunca',
      '9',
      'nenhuma dessas',
    )
    expect(doBot(c)).toEqual(
      expect.arrayContaining([
        ...NAO_ENTENDI.simNao,
        ...NAO_ENTENDI.data,
        ...NAO_ENTENDI.dataFutura,
        ...NAO_ENTENDI.escolha,
      ]),
    )
    expect(doBot(c).some((t) => t.includes('1º de maio de 2026'))).toBe(true)
    expect(respostas(c)).toEqual({
      situacao: 'nascido',
      filhoAte5Anos: true,
      dataNascimento: '2026-05-01',
      jaTrabalhouCarteira: false,
      atividadeSemCarteira: 'nenhuma',
    })
    expect(resultado(c)).toMatchObject({
      desfecho: 'marcar_reuniao',
      motivo: 'sem_carteira_atividade_propria',
      tags: ['m6a_nenhuma'],
    })
  })

  it('PG de 24 meses: pergunta seguro-desemprego e anos de carteira', () => {
    const base = ['bebê', '2', 'sim', '01/06/2026', 'sim', '1/12/2024']
    expect(digitar(...base).passo).toBe('PG')
    const c = digitar(...base, 'não recebi', 'uns 3 anos')
    expect(respostas(c)).toMatchObject({ recebeuSeguroDesemprego: false, anosCarteira: 3 })
    expect(resultado(c)).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
    })
  })

  it('filho com mais de 5 anos: desqualificado', () => {
    const c = digitar('meu bebê nasceu', '2', 'não')
    expect(resultado(c)).toMatchObject({ motivo: 'filho_acima_de_5_anos' })
  })
})

describe('BPC/LOAS criança autista', () => {
  it('B1 em sequência, B2 "não sei", B2a com valores digitados livres, sem laudo', () => {
    const c = digitar(
      'Bom dia',
      '5',
      '2',
      'sim, sou eu',
      'não',
      'não',
      'dois',
      'mora a avó sim',
      'não sei',
      'sim',
      'abc',
      'R$ 1.000,00',
      'não',
      'sim',
      '200',
      'não',
      'sim',
      'não',
    )
    expect(respostas(c)).toEqual({
      familia: ['pai_mae', 'irmao_solteiro', 'irmao_solteiro', 'outro'],
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: {
        tipo: 'estimada',
        parcelas: [
          { origem: 'trabalho', valor: 100_000 },
          { origem: 'beneficio', valor: 20_000 },
        ],
      },
      recebeBolsaFamilia: true,
      temLaudo: false,
    })
    expect(resultado(c)).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_laudo',
      tags: ['bpc_bolsa_familia'],
      retornoEmDias: 60,
    })
    expect(doBot(c)).toEqual(expect.arrayContaining([...BPC.b1Padrasto, ...NAO_ENTENDI.valor]))
    expect(ultimoDoBot(c)).toContain('2 meses')
  })

  it('com mãe e pai em casa não pergunta padrasto; renda acima do limite encerra no B3', () => {
    const c = digitar('meu filho é autista', 'sim', 'sim', '0', 'não', '2.000', 'não')
    expect(doBot(c)).not.toContain(BPC.b1Padrasto[0])
    expect(respostas(c)).toMatchObject({ familia: ['pai_mae', 'pai_mae'], rendaFamiliar: 200_000 })
    expect(resultado(c)).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })

  it('renda com laudo: reunião', () => {
    const c = digitar('LOAS', 'sim', 'não', 'não', '1', 'não', '800', 'não', 'tem sim')
    expect(resultado(c)).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('"não sei" dentro do B2a: encaminhar a humano com renda_desconhecida', () => {
    const c = digitar('autismo', 'sim', 'sim', '0', 'não', 'nao sei', 'sim', 'não sei', 'não')
    expect(respostas(c)).toMatchObject({ rendaPorPartes: { tipo: 'nao_estimou' } })
    expect(resultado(c)).toMatchObject({
      desfecho: 'encaminhar_humano',
      motivo: 'renda_desconhecida',
      tags: ['renda_desconhecida'],
    })
  })

  it('B2a sem ninguém com renda: renda zero', () => {
    const c = digitar('bpc', 'sim', 'não', 'não', '0', 'não', 'não sei', 'não', 'não', 'não')
    expect(respostas(c)).toMatchObject({ rendaPorPartes: { tipo: 'estimada', parcelas: [] } })
    expect(c.passo).toBe('B4')
  })
})

describe('depois do desfecho, voltar e recomeçar', () => {
  it('mensagem depois do desfecho recebe aviso de conversa encerrada', () => {
    const c = digitar('maternidade', '2', 'não', 'oi?')
    expect(ultimoDoBot(c)).toBe(NAO_ENTENDI.encerrada[0])
  })

  it('voltar apaga a última mensagem e o bot volta a perguntar o mesmo', () => {
    const acoes: Acao[] = [
      { tipo: 'enviar', texto: 'autismo', hora: '10:00' },
      { tipo: 'enviar', texto: 'sim', hora: '10:01' },
      { tipo: 'enviar', texto: '   ', hora: '10:01' },
      { tipo: 'voltar' },
    ]
    const e = acoes.reduce(reduzir, estadoInicial('09:59'))
    expect(e.digitadas).toEqual([{ texto: 'autismo', hora: '10:00' }])
    expect(ultimoDoBot(conversar(e.digitadas, CONFIG, e.horaInicio))).toBe(BPC.b1Mae[0])
  })

  it('recomeçar zera a conversa', () => {
    const e = [
      { tipo: 'enviar', texto: 'autismo', hora: '10:00' } as const,
      { tipo: 'recomecar', hora: '11:00' } as const,
    ].reduce(reduzir, estadoInicial('09:59'))
    expect(e).toEqual(estadoInicial('11:00'))
  })
})
