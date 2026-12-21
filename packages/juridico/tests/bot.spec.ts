import { describe, expect, it } from 'vitest'
import {
  baloesDeMidia,
  comecarBot,
  FIM_WHATSAPP,
  nomeUtilizavel,
  passarParaEquipe,
  responderBot,
  type PassoBot,
} from '../src/triagem/bot'
import type { ConfigTriagem } from '../src/triagem/dialogo'
import {
  AVISO_LGPD,
  BOAS_VINDAS,
  INTRO_FLUXO,
  BPC,
  DESFECHO_BPC,
  inicio,
  MATERNIDADE,
  PERGUNTA_ASSUNTO,
  saudacao,
  WHATSAPP,
} from '../src/triagem/mensagens'

const CONFIG: ConfigTriagem = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-02',
}

/** Primeira mensagem e as seguintes, com o estado passando por JSON (como no banco). */
function conversa(nomeWhatsapp: string | null, primeira: string | null, ...resto: string[]) {
  const passos: PassoBot[] = [comecarBot(primeira, nomeWhatsapp, CONFIG)]
  for (const t of resto) {
    const estado = JSON.parse(JSON.stringify(passos.at(-1)!.estado))
    passos.push(responderBot(estado, t, CONFIG))
  }
  return passos
}

describe('nomeUtilizavel', () => {
  it.each([
    ['Maria', 'Maria'],
    ['maria das graças', 'Maria das Graças'],
    ['Ana Paula 🌸', 'Ana Paula'],
    ['  JOÃO  ', 'João'],
    ['meu nome é Joana', 'Joana'],
    ['Sou a Fernanda', 'Fernanda'],
    ['me chamo Bia', 'Bia'],
  ])('"%s" → %s', (texto, nome) => {
    expect(nomeUtilizavel(texto)).toBe(nome)
  })

  it.each([
    null,
    '',
    '.',
    '~',
    '🌸🌸',
    '+55 96 99999-0000',
    'Maria2024',
    'oi',
    'Bom dia',
    'sim',
    'quero saber sobre o salário maternidade',
    'A',
  ])('"%s" não serve', (texto) => {
    expect(nomeUtilizavel(texto)).toBeNull()
  })
})

describe('primeira mensagem', () => {
  it('com nome e sem assunto: um balão com o nome, o assunto e o LGPD (21/12)', () => {
    const [p] = conversa('Maria', 'Oi, bom dia')
    expect(p!.baloes).toEqual(inicio(CONFIG.nomeEscritorio, 'Maria'))
    expect(p!.baloes).toEqual([
      `Oi, Maria! Sou a Deyzi, da ${CONFIG.nomeEscritorio} 😊 ${PERGUNTA_ASSUNTO}\n\n${AVISO_LGPD}`,
    ])
    expect(p!.estado).toMatchObject({ etapa: 'triagem', nome: 'Maria' })
    expect(p!.pergunta?.passo).toBe('B0')
    expect(p!.eventos).toEqual({})
  })

  it('com nome e já dizendo o assunto: um balão só com a primeira pergunta (21/12)', () => {
    const [p] = conversa('Maria', 'Oi, tô grávida e queria saber da maternidade')
    expect(p!.baloes).toEqual([
      `${saudacao(CONFIG.nomeEscritorio, 'Maria')} ${INTRO_FLUXO.maternidade} ${MATERNIDADE.situacao[0]}\n\n${AVISO_LGPD}`,
    ])
    expect(p!.baloes[0]).not.toMatch(/\n1 - /)
    expect(p!.baloes[0]).not.toContain(BOAS_VINDAS.maternidade[0])
    expect(p!.baloes).not.toContain(PERGUNTA_ASSUNTO)
    expect(p!.eventos).toEqual({ fluxo: 'maternidade' })
    expect(p!.pergunta?.passo).toBe('M1')
  })

  it('responde a 1ª mensagem só com o número da opção', () => {
    const [, p1] = conversa('Maria', 'oi', '1')
    expect(p1!.eventos).toEqual({ fluxo: 'maternidade' })
    expect(p1!.pergunta?.passo).toBe('M1')
    const [, p2] = conversa('Maria', 'oi', '2')
    expect(p2!.eventos).toEqual({ fluxo: 'bpc' })
  })

  it('só com mídia (texto null): início inteiro', () => {
    const [p] = conversa('Maria', null)
    expect(p!.baloes).toEqual(inicio(CONFIG.nomeEscritorio, 'Maria'))
  })
})

describe('pedido de nome', () => {
  it('perfil sem nome: pede o nome, agradece e guarda o assunto da 1ª mensagem', () => {
    const [p1, p2] = conversa('🌸', 'meu filho é autista', 'Joana')
    expect(p1!.baloes).toEqual(WHATSAPP.pedirNome(CONFIG.nomeEscritorio))
    expect(p1!.estado).toMatchObject({ etapa: 'nome', pendente: 'meu filho é autista' })
    expect(p1!.baloes).toHaveLength(1)
    expect(p2!.baloes).toEqual([
      `${WHATSAPP.agradecerNome('Joana')} ${INTRO_FLUXO.bpc} ${BPC.b1Mae[0]}\n\n${AVISO_LGPD}`,
    ])
    expect(p2!.eventos).toEqual({ nome: 'Joana', fluxo: 'bpc' })
    expect(p2!.estado).toMatchObject({ etapa: 'triagem', nome: 'Joana', pendente: null })
  })

  it('1ª mensagem sem assunto: depois do nome pergunta o assunto', () => {
    const [, p2] = conversa(null, 'oi', 'Joana')
    expect(p2!.baloes).toEqual([`Prazer, Joana! ${PERGUNTA_ASSUNTO}\n\n${AVISO_LGPD}`])
    expect(p2!.pergunta?.passo).toBe('B0')
  })

  it('resposta que não é nome: pede de novo uma vez, depois segue sem nome', () => {
    const [, p2, p3] = conversa(null, 'oi', 'sim', 'quero saber do bpc')
    expect(p2!.baloes).toEqual(WHATSAPP.pedirNomeDeNovo)
    expect(p2!.entendeu).toBe(false)
    expect(p2!.pergunta).toBeNull()
    // Sem saudação de novo; a resposta já diz o assunto.
    expect(p3!.baloes).toEqual([`${INTRO_FLUXO.bpc} ${BPC.b1Mae[0]}\n\n${AVISO_LGPD}`])
    expect(p3!.eventos).toEqual({ fluxo: 'bpc' })
    expect(p3!.estado.nome).toBeNull()
  })
})

describe('triagem e depois do desfecho', () => {
  it('chega ao desfecho e, na mensagem seguinte, avisa e passa para a equipe', () => {
    const passos = conversa(
      'Maria',
      'meu filho é autista',
      'sim',
      'sim',
      '2',
      'não',
      '1200',
      'não',
      'não',
      'obrigada',
      'oi?',
    )
    const desfecho = passos.at(-3)!
    expect(desfecho.baloes).toEqual(DESFECHO_BPC.sem_laudo)
    expect(desfecho.eventos).toEqual({ concluiu: true })
    expect(desfecho.leitura?.resultado).toMatchObject({ motivo: 'sem_laudo', retornoEmDias: 60 })

    const depois = passos.at(-2)!
    expect(depois.baloes).toEqual(FIM_WHATSAPP.encerrada)
    expect(depois.eventos).toEqual({ passouParaEquipe: true })
    expect(depois.estado.etapa).toBe('equipe')

    const calado = passos.at(-1)!
    expect(calado.baloes).toEqual([])
    expect(calado.eventos).toEqual({})
  })

  it('resposta não entendida volta com entendeu = false e a pergunta em aberto', () => {
    const p = conversa('Maria', 'grávida', 'hmm', 'blá').at(-1)!
    expect(p.entendeu).toBe(false)
    expect(p.pergunta?.esperado).toMatchObject({ tipo: 'escolha' })
  })

  it('passarParaEquipe cala o bot em qualquer etapa', () => {
    const [p] = conversa('Maria', 'oi')
    const e = passarParaEquipe(p!.estado)
    expect(e.etapa).toBe('equipe')
    expect(responderBot(e, 'oi', CONFIG).baloes).toEqual([])
    expect(passarParaEquipe(null).etapa).toBe('equipe')
  })
})

describe('mídia sem texto', () => {
  it('áudio sem transcrição pede para escrever; áudio ruim pede de novo; arquivo agradece', () => {
    expect(baloesDeMidia(['arquivo', 'audio_sem_transcricao'])).toEqual(
      WHATSAPP.audioSemTranscricao,
    )
    expect(baloesDeMidia(['audio_nao_entendido'])).toEqual(WHATSAPP.audioNaoEntendido)
    expect(baloesDeMidia(['arquivo'])).toEqual(WHATSAPP.midiaRecebida)
  })
})
