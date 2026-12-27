// Em que passo o cliente está, a partir das opções do envio e dos eventos (E22). Puro.

/** Espelha OpcoesEnvelope de packages/db (schema/modulos/assinatura.ts). */
export interface OpcoesEnvelope {
  whatsapp: boolean
  email: boolean
  selfie: boolean
  localizacao: boolean
  govbr: boolean
}

export type Passo = 'ler' | 'codigo' | 'selfie' | 'nome' | 'revisar' | 'pronto' | 'govbr'
export type Encerrado = 'expirado' | 'cancelado'

export type TipoEvento =
  | 'enviado'
  | 'reenviado'
  | 'aberto'
  | 'aceite'
  | 'codigo_enviado'
  | 'codigo_validado'
  | 'codigo_invalido'
  | 'selfie'
  | 'nome'
  | 'localizacao'
  | 'concluido'
  | 'escritorio_assinou'
  | 'expirado'
  | 'cancelado'
  | 'govbr_enviado'
  | 'govbr_conferido'

export const OPCOES_PADRAO: OpcoesEnvelope = {
  whatsapp: true,
  email: true,
  selfie: true,
  localizacao: true,
  govbr: false,
}

/** Passos que este envio pede, na ordem da tela (5 pontinhos no topo). */
export function passosDoEnvio(o: OpcoesEnvelope): Exclude<Passo, 'pronto' | 'govbr'>[] {
  const p: Exclude<Passo, 'pronto' | 'govbr'>[] = ['ler']
  if (o.whatsapp || o.email) p.push('codigo')
  if (o.selfie) p.push('selfie')
  p.push('nome', 'revisar')
  return p
}

/**
 * Próximo passo do cliente. `nome` entra quando o nome foi gravado; o passo revisar só termina
 * com `concluido`.
 */
export function passoAtual(
  o: OpcoesEnvelope,
  eventos: readonly TipoEvento[],
  status: string,
  expiraEm: Date,
  agora = new Date(),
): Passo | Encerrado {
  const tem = (t: TipoEvento) => eventos.includes(t)
  if (
    tem('concluido') ||
    tem('govbr_conferido') ||
    status === 'assinado' ||
    status === 'aguardando_escritorio'
  )
    return 'pronto'
  if (status === 'cancelado' || tem('cancelado')) return 'cancelado'
  if (status === 'expirado' || expiraEm.getTime() < agora.getTime()) return 'expirado'
  if (!tem('aceite')) return 'ler'
  if ((o.whatsapp || o.email) && !tem('codigo_validado')) return 'codigo'
  if (o.selfie && !tem('selfie')) return 'selfie'
  if (!tem('nome')) return 'nome'
  return 'revisar'
}

/** Status do envelope para a etiqueta do escritório. */
export function rotuloStatus(status: string): {
  texto: string
  tom: 'marca' | 'ok' | 'alerta' | 'neutro'
} {
  switch (status) {
    case 'assinado':
      return { texto: 'Assinado', tom: 'ok' }
    case 'aguardando_escritorio':
      return { texto: 'Falta o escritório', tom: 'marca' }
    case 'aberto':
      return { texto: 'Cliente abriu', tom: 'alerta' }
    case 'expirado':
      return { texto: 'Link vencido', tom: 'neutro' }
    case 'cancelado':
      return { texto: 'Cancelado', tom: 'neutro' }
    default:
      return { texto: 'Aguardando cliente', tom: 'alerta' }
  }
}
