import type { Mensagem } from './componentes/Balao'
import type { Estado, Leitura } from './estado'
import {
  BOAS_VINDAS,
  DESFECHO_BPC,
  DESFECHO_MATERNIDADE,
  ERRO,
  INICIO,
  NOTA_DESFECHO,
  PERGUNTA_BPC,
  PERGUNTA_M2_REPETIDA,
  PERGUNTA_MATERNIDADE,
} from './mensagens'
import { textoRespostaBpc, textoRespostaMaternidade } from './texto-respostas'

/** Balões da conversa, montados só a partir do estado e da leitura do motor. */
export function montarMensagens(estado: Estado, leitura: Leitura | null): Mensagem[] {
  const msgs: Mensagem[] = []
  const add = (autor: Mensagem['autor'], texto: string) =>
    msgs.push({ id: String(msgs.length), autor, texto })

  add('bot', INICIO.saudacao)

  if (estado.tela === 'inicio' || leitura === null) {
    if (estado.tela === 'inicio') {
      for (const texto of estado.naoEntendidas) {
        add('pessoa', texto)
        add('bot', INICIO.naoEntendi)
      }
    }
    return msgs
  }

  add('pessoa', estado.mensagemInicial ?? INICIO.fluxo[estado.fluxo])
  add('bot', BOAS_VINDAS[estado.fluxo])

  if (leitura.fluxo === 'maternidade') {
    for (const t of leitura.turnos) {
      add('bot', t.repetida ? PERGUNTA_M2_REPETIDA : PERGUNTA_MATERNIDADE[t.campo])
      if (t.entrada) add('pessoa', textoRespostaMaternidade(t.entrada))
    }
  } else {
    for (const t of leitura.turnos) {
      add('bot', PERGUNTA_BPC[t.campo])
      if (t.entrada) add('pessoa', textoRespostaBpc(t.entrada))
    }
  }

  const r = leitura.resultado
  if (r.tipo === 'erro') {
    add('bot', ERRO)
  } else if (r.tipo === 'desfecho') {
    add('bot', textoDesfecho(leitura))
    add('nota', NOTA_DESFECHO[r.desfecho])
  }
  return msgs
}

function textoDesfecho(l: Leitura): string {
  if (l.fluxo === 'maternidade') {
    return l.resultado.tipo === 'desfecho' ? DESFECHO_MATERNIDADE[l.resultado.motivo] : ''
  }
  return l.resultado.tipo === 'desfecho' ? DESFECHO_BPC[l.resultado.motivo] : ''
}
