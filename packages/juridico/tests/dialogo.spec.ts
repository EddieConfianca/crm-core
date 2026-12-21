import { describe, expect, it } from 'vitest'
import {
  conversar,
  type ConfigTriagem,
  type Conversa,
  type TextosFim,
} from '../src/triagem/dialogo'
import {
  BPC,
  BOAS_VINDAS,
  DESFECHO_MATERNIDADE,
  DESFECHO_PLANEJAMENTO,
  LISTA,
  MATERNIDADE,
  NAO_ENTENDI,
  OPCOES_FLUXO,
  PLANEJAMENTO,
} from '../src/triagem/mensagens'

const FIM: TextosFim = { encerrada: ['fim da conversa'], erro: ['erro do motor'] }
const ENCERRADA = FIM.encerrada

const CONFIG: ConfigTriagem = {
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
    FIM,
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
    // Recepção de 21/12: um balão só, pergunta aberta (sem lista numerada) e LGPD no fim.
    expect(doBot(c)).toHaveLength(1)
    expect(doBot(c)[0]).toContain('Escritório Teste')
    expect(doBot(c)[0]).toMatch(/LGPD\)\.$/)
    expect(doBot(c)[0]).not.toMatch(/\n1 - /)
    expect(c.leitura).toBeNull()
    expect(c.passo).toBe('B0')
  })

  it('mensagem sem palavra-chave leva às opções numeradas; número fora da lista pede de novo', () => {
    const c = digitar('Bom dia', '5')
    expect(c.leitura).toBeNull()
    expect(ultimoDoBot(c)).toBe(`${NAO_ENTENDI.escolha[0]![0]}\n${OPCOES_FLUXO}`)
    expect(ultimoDoBot(digitar('Bom dia'))).toContain('1 - salário-maternidade')
    expect(ultimoDoBot(digitar('Bom dia', '5', 'hã?'))).toContain('1 - salário-maternidade')
    expect(digitar('Bom dia', '5', '1').leitura?.fluxo).toBe('maternidade')
    expect(digitar('Bom dia', 'é sobre meu filho autista').leitura?.fluxo).toBe('bpc')
  })
})

describe('planejamento previdenciário (opção 3, roteiro de 16/12)', () => {
  it('"3": conversa informal com 3 perguntas, uma de cada vez', () => {
    const c = digitar('3')
    expect(c.leitura?.fluxo).toBe('planejamento')
    expect(c.encerrada).toBe(false)
    expect(c.passo).toBe('P1')
    expect(doBot(c).slice(-1)).toEqual([`${BOAS_VINDAS.planejamento[0]} ${PLANEJAMENTO.idade[0]}`])
    expect(ultimoDoBot(digitar('3', 'tenho 54'))).toBe(PLANEJAMENTO.tempoContribuicao[0])
    expect(ultimoDoBot(digitar('3', '54', 'uns 28 anos de carteira'))).toBe(
      PLANEJAMENTO.servidorPublico[0],
    )
  })

  it('com as 3 respostas: qualificado, contato no mesmo dia, sem preço nem pedido de extrato', () => {
    const c = digitar('3', '54', '28', 'não')
    expect(respostas(c)).toEqual({ idade: 54, tempoContribuicao: 28, servidorPublico: false })
    expect(resultado(c)).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'planejamento_previdenciario',
      retornoEmDias: 0,
    })
    expect(c.encerrada).toBe(true)
    expect(doBot(c).slice(-1)).toEqual([...DESFECHO_PLANEJAMENTO.planejamento_previdenciario])
    const tudo = doBot(c).join(' ').toLowerCase()
    expect(tudo).not.toMatch(/r\$|extrato|cnis/)
  })

  it('"não sei" no tempo de contribuição vale como resposta', () => {
    const c = digitar('3', '58', 'não sei', 'sim')
    expect(respostas(c)).toEqual({
      idade: 58,
      tempoContribuicao: 'nao_sabe',
      servidorPublico: true,
    })
    expect(doBot(c)).toContain(PLANEJAMENTO.tempoNaoSabe[0])
  })

  it('servidor: "sou CLT" e "carteira assinada" valem como não (conversa de 18/12)', () => {
    for (const t of ['sou CLT', 'Carteira assinada', 'sempre trabalhei em empresa', 'celetista']) {
      expect(respostas(digitar('3', '50', '20', t)), t).toMatchObject({ servidorPublico: false })
    }
  })

  it('servidor: aceita "trabalhei na prefeitura", "nunca fui" e "não sei"', () => {
    expect(respostas(digitar('3', '50', '20', 'trabalhei 10 anos na prefeitura'))).toMatchObject({
      servidorPublico: true,
    })
    expect(respostas(digitar('3', '50', '20', 'nunca fui'))).toMatchObject({
      servidorPublico: false,
    })
    expect(respostas(digitar('3', '50', '20', 'não sei'))).toMatchObject({
      servidorPublico: 'nao_sabe',
    })
  })

  it('idade fora da faixa ou tempo maior que a idade permite: pergunta de novo', () => {
    expect(ultimoDoBot(digitar('3', '200'))).toBe(NAO_ENTENDI.idade[0]![0])
    const c = digitar('3', '30', '25')
    expect(c.passo).toBe('P2')
    expect(ultimoDoBot(c)).toBe(NAO_ENTENDI.tempoContribuicao[0]![0])
  })

  it('por palavra ("quero me aposentar") e depois da lista numerada', () => {
    expect(digitar('quero me aposentar').leitura?.fluxo).toBe('planejamento')
    expect(digitar('Bom dia', '3').leitura?.fluxo).toBe('planejamento')
    expect(digitar('Bom dia', 'planejamento').leitura?.fluxo).toBe('planejamento')
  })

  it('depois do desfecho o bot não pergunta mais nada', () => {
    expect(ultimoDoBot(digitar('3', '54', '28', 'não', 'oi?'))).toBe(ENCERRADA[0])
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
      expect.arrayContaining([...NAO_ENTENDI.partoPassado[0]!, ...NAO_ENTENDI.meses[0]!]),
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
  it('respostas mal formatadas, data só com mês e M6a nenhuma: desqualificado', () => {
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
        ...NAO_ENTENDI.simNao[0]!,
        ...NAO_ENTENDI.data[0]!,
        ...NAO_ENTENDI.dataFutura[1]!,
        `${NAO_ENTENDI.escolha[0]![0]}\n${LISTA.atividade}`,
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
    expect(resultado(c)).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_qualidade_segurada',
      tags: [],
    })
    expect(doBot(c).slice(-5)).toEqual([...DESFECHO_MATERNIDADE.sem_qualidade_segurada])
    expect(doBot(c).some((t) => t.includes('contribuinte facultativa antes do parto'))).toBe(true)
  })

  it.each([
    ['1', 'MEI'],
    ['trabalhava por conta própria', 'autônoma'],
    ['3', 'rural'],
  ])('M6a "%s" (%s): reunião', (texto) => {
    const c = digitar('maternidade', '2', 'sim', '01/05/2026', 'não', texto)
    expect(resultado(c)).toMatchObject({
      desfecho: 'marcar_reuniao',
      motivo: 'sem_carteira_atividade_propria',
      tags: [],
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
    expect(doBot(c)).toEqual(expect.arrayContaining([...BPC.b1Padrasto, ...NAO_ENTENDI.valor[0]!]))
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

describe('depois do desfecho', () => {
  it('mensagem depois do desfecho recebe aviso de conversa encerrada', () => {
    const c = digitar('maternidade', '2', 'não', 'oi?')
    expect(ultimoDoBot(c)).toBe(ENCERRADA[0])
  })
})

describe('respostas naturais nas perguntas de sim/não', () => {
  const ateOutros = ['autismo', 'sim', 'não', 'não', '1']

  it.each(['minha mãe', 'a avó e um tio', 'o namorado da minha filha', 'cunhado'])(
    '"Mora mais alguém?" → "%s" é sim e o texto fica anotado',
    (texto) => {
      const c = digitar(...ateOutros, texto)
      expect(respostas(c)).toMatchObject({
        familia: ['pai_mae', 'irmao_solteiro', 'outro'],
      })
      expect(c.anotacoes).toEqual([{ passo: 'B1', pergunta: BPC.b1Outros[0], texto }])
      expect(ultimoDoBot(c)).toBe(BPC.rendaFamiliar[1])
    },
  )

  it.each(['ninguém', 'só nós', 'mais ninguém', 'só a gente mesmo', 'nenhum parente'])(
    '"Mora mais alguém?" → "%s" é não',
    (texto) => {
      const c = digitar(...ateOutros, texto)
      expect(respostas(c)).toMatchObject({ familia: ['pai_mae', 'irmao_solteiro'] })
      expect(c.anotacoes).toEqual([])
    },
  )

  it('mãe respondendo "moro sozinha com ele", pai "faleceu": pergunta padrasto', () => {
    const c = digitar('autismo', 'moro sozinha com ele', 'ele faleceu')
    expect(ultimoDoBot(c)).toBe(BPC.b1Padrasto[0])
  })

  it('"recebo sim" e "tem laudo" valem como sim', () => {
    const c = digitar('autismo', 'sim', 'sim', '0', 'não', '1.200', 'recebo sim', 'tem laudo')
    expect(respostas(c)).toMatchObject({ recebeBolsaFamilia: true, temLaudo: true })
    expect(resultado(c)).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('"ele tem 7 anos" não é lido como sim no M5', () => {
    const c = digitar('maternidade', '2', 'ele tem 7 anos')
    expect(ultimoDoBot(c)).toBe(NAO_ENTENDI.simNao[0]![0])
  })
})

describe('quando o bot não entende, reformula em vez de repetir', () => {
  it('sim/não: 2ª vez oferece opções numeradas e aceita o número', () => {
    const base = ['autismo', 'talvez', 'hmm']
    const c = digitar(...base)
    const retentativas = doBot(c).slice(-2)
    expect(retentativas).toEqual([
      NAO_ENTENDI.simNao[0]![0],
      'Me responde com o número:\n1 - sim\n2 - não',
    ])
    const depois = digitar(...base, '1')
    expect(ultimoDoBot(depois)).toBe(BPC.b1Pai[0])
  })

  it('nunca manda a mesma frase de "não entendi" duas vezes seguidas', () => {
    for (const base of [
      ['autismo', 'sim', 'sim', '0', 'não'],
      ['maternidade', '2', 'sim'],
      ['maternidade', 'x'],
    ]) {
      const c = digitar(...base, 'abc', 'abc', 'abc', 'abc')
      const ultimos = doBot(c).slice(-6)
      for (let i = 1; i < ultimos.length; i++) expect(ultimos[i]).not.toBe(ultimos[i - 1])
    }
  })

  it('pergunta aberta aceita jeitos de responder sem número (21/12)', () => {
    for (const [t, v] of [
      ['tive minha filha mês passado', 'nascido'],
      ['ela tem 3 meses', 'nascido'],
      ['ganhei neném em outubro', 'nascido'],
      ['to com 7 meses de gravidez', 'gestante'],
      ['ainda tá na barriga', 'gestante'],
    ] as const) {
      expect(respostas(digitar('maternidade', t)), t).toMatchObject({ situacao: v })
    }
    expect(digitar('Bom dia', 'quero me aposentar').leitura?.fluxo).toBe('planejamento')
  })

  it('escolha: 2ª vez repete a lista numerada', () => {
    const c = digitar('maternidade', 'oi', 'oi')
    expect(doBot(c).slice(-1)).toEqual([`${NAO_ENTENDI.escolha[1]![0]}\n${LISTA.situacao}`])
  })

  it('data: cada falha traz um exemplo diferente', () => {
    const c = digitar('maternidade', '2', 'sim', 'abc', 'abc', 'abc')
    expect(doBot(c).slice(-3)).toEqual([
      NAO_ENTENDI.data[0]![0],
      NAO_ENTENDI.data[1]![0],
      NAO_ENTENDI.data[2]![0],
    ])
  })

  it('M4/M7: 2ª vez lista as opções numeradas', () => {
    const c = digitar('maternidade', '2', 'sim', '01/06/2026', 'sim', 'hã', 'hã')
    expect(doBot(c).slice(-2)).toEqual([...MATERNIDADE.demissaoDeNovo[1]!])
    expect(
      resultado(digitar('maternidade', '2', 'sim', '01/06/2026', 'sim', 'hã', 'hã', '2')),
    ).toMatchObject({
      motivo: 'trabalho_sem_registro',
    })
  })
})

describe('maternidade, saída no nascimento ou depois (M7a a M7c, decisão de 02/12)', () => {
  /** Bebê nasceu em 01/06/2026; última saída em 15/07/2026, depois do nascimento. */
  const base = ['maternidade', '2', 'sim', '01/06/2026', 'sim', '15/07/2026'] as const
  const ate = (...mais: string[]) => digitar(...base, ...mais)

  it('saída depois do nascimento leva ao M7a', () => {
    const c = ate()
    expect(c.passo).toBe('M7a')
    expect(doBot(c).slice(-2)).toEqual([...MATERNIDADE.trabalhavaNoNascimento])
  })

  it('saída no próprio dia do nascimento também leva ao M7a', () => {
    expect(digitar('maternidade', '2', 'sim', '01/06/2026', 'sim', '01/06/2026').passo).toBe('M7a')
  })

  it('M7a sim, M7b sim: desqualificado, licença já recebida', () => {
    const c = ate('sim, estava', 'recebi sim')
    expect(resultado(c)).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'licenca_ja_recebida',
      tags: [],
    })
    expect(doBot(c).slice(-3)).toEqual([...DESFECHO_MATERNIDADE.licenca_ja_recebida])
  })

  it('M7a sim, M7b não: reunião com tag licenca_nao_paga', () => {
    const c = ate('sim', 'não recebi nada')
    expect(c.passo).toBe('M7b')
    expect(resultado(c)).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'licenca_nao_paga',
      tags: ['licenca_nao_paga'],
    })
  })

  it('M7a não, M7c com data antes do nascimento: análise PG (reunião)', () => {
    const c = ate('não', '10/03/2026')
    expect(respostas(c)).toMatchObject({
      trabalhavaNoNascimento: false,
      saidaAntesDoNascimento: '2026-03-10',
    })
    expect(resultado(c)).toMatchObject({ desfecho: 'marcar_reuniao', motivo: 'periodo_de_graca' })
  })

  it('M7c aceita mês e ano (dia 1, com aviso)', () => {
    const c = ate('não', 'março de 2026')
    expect(respostas(c)).toMatchObject({ saidaAntesDoNascimento: '2026-03-01' })
    expect(resultado(c)).toMatchObject({ motivo: 'periodo_de_graca' })
  })

  it('M7c com data no nascimento ou depois: pergunta de novo, sem repetir a frase', () => {
    const c = ate('não', '01/06/2026')
    expect(c.passo).toBe('M7c')
    expect(resultado(c)).toEqual({ tipo: 'pergunta', campo: 'saidaAntesDoNascimento' })
    expect(respostas(c)).not.toHaveProperty('saidaAntesDoNascimento')
    expect(doBot(c).slice(-2)).toEqual([...MATERNIDADE.saidaAntesDeNovo[0]!])

    const c2 = ate('não', '01/06/2026', '20/06/2026')
    expect(doBot(c2).slice(-2)).toEqual([...MATERNIDADE.saidaAntesDeNovo[1]!])

    const c3 = ate('não', '01/06/2026', '20/06/2026', '10/01/2023')
    expect(resultado(c3)).toMatchObject({ tipo: 'desfecho', motivo: 'fora_do_periodo_de_graca' })
  })

  it('M7c "não sei" pede o mês e o ano', () => {
    const c = ate('não', 'não lembro')
    expect(c.passo).toBe('M7c')
    expect(doBot(c).slice(-1)).toEqual([...MATERNIDADE.saidaAntesNaoSei[0]!])
  })

  it('saída antes do nascimento não passa pelo M7a', () => {
    const c = digitar('maternidade', '2', 'sim', '01/06/2026', 'sim', '10/03/2026')
    expect(resultado(c)).toMatchObject({ motivo: 'periodo_de_graca' })
    expect(respostas(c)).not.toHaveProperty('trabalhavaNoNascimento')
  })
})
