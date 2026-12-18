// Follow-up (18/12): lembretes da Deyzi quando a equipe devolve a conversa ao bot. Padrão do
// app quando o funil não tem configuração: 3 lembretes, 24 h entre eles; sem resposta 24 h depois
// do último, encerra a conversa e o atendimento vai para Perdido.

export interface Lembrete {
  /** Horas desde o anterior (o 1º conta da hora em que a conversa foi devolvida). */
  horas: number
  /** Aceita os marcadores dos textos padrão ({primeiro_nome}, {escritorio}...). */
  texto: string
}

export const LEMBRETES_PADRAO: Lembrete[] = [
  {
    horas: 24,
    texto:
      'Oi, {primeiro_nome}! Passando para saber se posso continuar te ajudando com o seu atendimento.',
  },
  {
    horas: 24,
    texto:
      'Oi, {primeiro_nome}, tudo bem? Seguimos à disposição para continuar seu atendimento. É só responder por aqui.',
  },
  {
    horas: 24,
    texto:
      '{primeiro_nome}, este é o nosso último lembrete. Se quiser continuar, é só mandar uma mensagem por aqui.',
  },
]

/** Quando sai o próximo passo depois de `enviados` lembretes (o último espera o mesmo intervalo). */
export function proximoEm(lembretes: readonly Lembrete[], enviados: number, desde: Date): Date {
  const l = lembretes[Math.min(enviados, lembretes.length - 1)]!
  return new Date(desde.getTime() + l.horas * 3_600_000)
}
