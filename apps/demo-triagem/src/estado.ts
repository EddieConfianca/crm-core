import type { MensagemDigitada } from '@crmcore/juridico'

/** Tudo o que a simulação guarda: a hora de início e as mensagens digitadas. Nada sai do navegador. */
export interface Estado {
  horaInicio: string
  digitadas: MensagemDigitada[]
}

export type Acao =
  | { tipo: 'enviar'; texto: string; hora: string }
  /** Apaga a última mensagem digitada; a conversa é refeita sem ela. */
  | { tipo: 'voltar' }
  | { tipo: 'recomecar'; hora: string }

export function estadoInicial(hora: string): Estado {
  return { horaInicio: hora, digitadas: [] }
}

export function reduzir(estado: Estado, acao: Acao): Estado {
  switch (acao.tipo) {
    case 'enviar': {
      const texto = acao.texto.trim()
      if (!texto) return estado
      return { ...estado, digitadas: [...estado.digitadas, { texto, hora: acao.hora }] }
    }
    case 'voltar':
      return { ...estado, digitadas: estado.digitadas.slice(0, -1) }
    case 'recomecar':
      return estadoInicial(acao.hora)
  }
}

/** Hora local no formato HH:MM, para os balões. */
export function horaAgora(agora: Date = new Date()): string {
  return agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}
