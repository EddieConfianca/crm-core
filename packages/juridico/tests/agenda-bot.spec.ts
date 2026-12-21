import { describe, expect, it } from 'vitest'
import type { Intervalo } from '../src/agenda/horarios'
import {
  comecarBot,
  confirmarReuniao,
  oferecerAgenda,
  reoferecerAgenda,
  responderBot,
  type EstadoBot,
  type PassoBot,
} from '../src/triagem/bot'
import type { ConfigTriagem } from '../src/triagem/dialogo'
import { AGENDA, DESFECHO_PLANEJAMENTO, REUNIAO, WHATSAPP } from '../src/triagem/mensagens'

const CONFIG: ConfigTriagem = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-15',
}
const FUSO = 'America/Manaus'

const HORARIOS: Intervalo[] = [
  { inicio: '2026-12-15T18:00:00.000Z', fim: '2026-12-15T18:30:00.000Z' }, // ter 14h
  { inicio: '2026-12-16T13:00:00.000Z', fim: '2026-12-16T13:30:00.000Z' }, // qua 9h
  { inicio: '2026-12-17T13:00:00.000Z', fim: '2026-12-17T13:30:00.000Z' }, // qui 9h
]

const json = <T>(x: T): T => JSON.parse(JSON.stringify(x))

/** Planejamento até o desfecho e a oferta de horários. */
function ofertado(): PassoBot {
  let p = comecarBot('quero planejar minha aposentadoria', 'Maria', CONFIG)
  for (const t of ['54', '28', 'não']) p = responderBot(json(p.estado), t, CONFIG)
  expect(p.eventos.concluiu).toBe(true)
  return oferecerAgenda(p, 'planejamento', {
    horarios: HORARIOS,
    fuso: FUSO,
    nomeAdvogado: 'o Dr. Antonio',
  })
}

describe('oferta de horários no desfecho "marcar reunião"', () => {
  it('troca o aviso de contato pela frase chamativa e pelos horários numerados', () => {
    const p = ofertado()
    expect(p.estado.etapa).toBe('agenda')
    expect(p.baloes).not.toContain(DESFECHO_PLANEJAMENTO.planejamento_previdenciario.at(-1))
    expect(p.baloes).toContain(AGENDA.chamativa.planejamento)
    expect(p.baloes).toContain(AGENDA.oferta('o Dr. Antonio'))
    expect(p.baloes.at(-1)).toBe(
      '1 - terça, 15/12, às 14h\n2 - quarta, 16/12, às 9h\n3 - quinta, 17/12, às 9h\n4 - nenhum desses horários serve',
    )
    expect(p.pergunta?.esperado.tipo).toBe('escolha')
    expect(p.eventos.concluiu).toBe(true)
  })

  it('BPC: tira o "vou passar seu contato" e põe a frase do benefício', () => {
    let p = comecarBot('autismo', 'Ana', CONFIG)
    for (const t of ['sim', 'sim', '2', 'sim', '1200', 'não', 'sim']) {
      p = responderBot(json(p.estado), t, CONFIG)
    }
    expect(p.eventos.concluiu).toBe(true)
    expect(p.baloes).toContain(REUNIAO)
    const o = oferecerAgenda(p, 'bpc', {
      horarios: HORARIOS,
      fuso: FUSO,
      nomeAdvogado: 'o Dr. Antonio',
    })
    expect(o.baloes).not.toContain(REUNIAO)
    expect(o.baloes).toContain(AGENDA.chamativa.bpc)
  })

  it('sem horário livre: o passo fica como estava', () => {
    let p = comecarBot('quero planejar minha aposentadoria', 'Maria', CONFIG)
    for (const t of ['54', '28', 'não']) p = responderBot(json(p.estado), t, CONFIG)
    expect(oferecerAgenda(p, 'planejamento', { horarios: [], fuso: FUSO, nomeAdvogado: 'x' })).toBe(
      p,
    )
  })
})

describe('escolha do horário', () => {
  const responder = (t: string, estado: EstadoBot = ofertado().estado) =>
    responderBot(json(estado), t, CONFIG)

  it('pelo número: pede o e-mail; com o e-mail, evento com horário e convidado', () => {
    const r = responder('2')
    expect(r.baloes).toEqual(AGENDA.pedirEmail)
    expect(r.eventos.horarioEscolhido).toBeUndefined()
    const e = responder('é Maria.Souza@Gmail.com', r.estado)
    expect(e.eventos).toEqual({ horarioEscolhido: HORARIOS[1], email: 'maria.souza@gmail.com' })
    expect(e.baloes).toEqual([]) // o app confirma depois de criar
  })

  it('"não tenho" ou 2 tentativas sem e-mail: marca sem convidado', () => {
    const r = responder('2')
    expect(responder('não tenho', r.estado).eventos).toEqual({ horarioEscolhido: HORARIOS[1] })
    const errado = responder('maria arroba gmail', r.estado)
    expect(errado.baloes).toEqual(AGENDA.emailNaoEntendi)
    expect(errado.pergunta).toBeNull() // sem IA para e-mail
    expect(responder('???', errado.estado).eventos).toEqual({ horarioEscolhido: HORARIOS[1] })
  })

  it('pelo dia da semana, quando só um horário cai nele', () => {
    const r = responder('pode ser quinta')
    expect(r.baloes).toEqual(AGENDA.pedirEmail)
    expect(responder('não tenho', r.estado).eventos.horarioEscolhido).toEqual(HORARIOS[2])
  })

  it('pelo dia e pela hora, do jeito da pessoa (21/12)', () => {
    const escolhido = (t: string) =>
      responder('não tenho', responder(t).estado).eventos.horarioEscolhido
    expect(escolhido('terça às 14')).toEqual(HORARIOS[0])
    expect(escolhido('quarta 9h')).toEqual(HORARIOS[1])
    expect(escolhido('dia 17 às 9')).toEqual(HORARIOS[2])
    expect(escolhido('16/12 9:00')).toEqual(HORARIOS[1])
    // Hora que não está na lista: não entende e mostra a lista de novo.
    expect(responder('às 10').baloes[0]).toBe(AGENDA.naoEntendi)
  })

  it('9h sozinho bate em dois horários (qua e qui): pergunta de novo', () => {
    expect(responder('9h').baloes[0]).toBe(AGENDA.naoEntendi)
  })

  it('"nenhum" ou a última opção: equipe combina outro horário', () => {
    for (const t of ['4', 'nenhum serve', 'não consigo nesses dias']) {
      const r = responder(t)
      expect(r.eventos.semHorario).toBe(true)
      expect(r.baloes).toEqual(AGENDA.semHorario)
      expect(r.estado.etapa).toBe('triagem')
    }
  })

  it('não entendeu: repete a lista; na 3ª vez passa para a equipe combinar', () => {
    const r1 = responder('hã?')
    expect(r1.entendeu).toBe(false)
    expect(r1.baloes[0]).toBe(AGENDA.naoEntendi)
    const r2 = responder('???', r1.estado)
    const r3 = responder('oi', r2.estado)
    expect(r3.eventos.semHorario).toBe(true)
  })

  it('depois de confirmar, a próxima mensagem vai para a equipe como antes', () => {
    const escolhido = responder('a@b.com', responder('1').estado)
    const c = confirmarReuniao(
      escolhido.estado,
      HORARIOS[0]!,
      'https://meet.google.com/abc-defg-hij',
      true,
    )
    expect(c.baloes).toEqual(
      AGENDA.confirmada('terça, 15/12, às 14h', 'https://meet.google.com/abc-defg-hij', true),
    )
    expect(c.baloes).toContain('Também te mandei o convite por e-mail.')
    expect(c.estado.etapa).toBe('triagem')
    const depois = responderBot(json(c.estado), 'obrigada', CONFIG)
    expect(depois.eventos.passouParaEquipe).toBe(true)
    expect(depois.baloes).toEqual(WHATSAPP.depoisDoDesfecho)
  })

  it('horário ocupado no meio do caminho: oferece os livres de novo, ou passa para a equipe', () => {
    const escolhido = responder('a@b.com', responder('1').estado)
    const de = reoferecerAgenda(escolhido.estado, HORARIOS.slice(1), 'a@b.com')
    expect(de.estado.etapa).toBe('agenda')
    expect(de.baloes[0]).toBe(AGENDA.ocupado[0])
    // E-mail já informado: escolhe de novo e marca, sem perguntar outra vez.
    expect(responderBot(json(de.estado), '1', CONFIG).eventos).toEqual({
      horarioEscolhido: HORARIOS[1],
      email: 'a@b.com',
    })
    const nada = reoferecerAgenda(escolhido.estado, [])
    expect(nada.eventos.semHorario).toBe(true)
    expect(nada.estado.etapa).toBe('triagem')
  })
})

describe('fechamento do planejamento sem agenda (revisto em 18/12)', () => {
  function fechado(nome: string): PassoBot {
    let p = comecarBot('quero planejar minha aposentadoria', nome, CONFIG)
    for (const t of ['54', '28', 'sou CLT']) p = responderBot(json(p.estado), t, CONFIG)
    expect(p.eventos.concluiu).toBe(true)
    return p
  }

  it('um balão só, com o primeiro nome, que já pergunta o dia e o horário', () => {
    const p = fechado('Diene Souza')
    expect(p.baloes.at(-1)).toBe(
      'Obrigada, Diene! O próximo passo é uma conversa gratuita com o nosso advogado, por vídeo. Qual o melhor dia e horário pra você?',
    )
    expect(p.baloes.join(' ')).not.toMatch(/especialista|passei seu contato/)
  })

  it('a pessoa diz o horário: "Anotado!" e a conversa vai para a equipe', () => {
    const depois = responderBot(json(fechado('Diene').estado), 'amanhã às 10h', CONFIG)
    expect(depois.baloes).toEqual(WHATSAPP.depoisDoPlanejamento)
    expect(depois.eventos.passouParaEquipe).toBe(true)
  })

  it('com a agenda, o balão com o nome também sai e entram os horários', () => {
    const p = oferecerAgenda(fechado('Diene'), 'planejamento', {
      horarios: HORARIOS,
      fuso: FUSO,
      nomeAdvogado: 'o Dr. Antonio',
    })
    expect(p.baloes.join(' ')).not.toContain('Qual o melhor dia')
    expect(p.baloes).toContain(AGENDA.chamativa.planejamento)
  })
})
