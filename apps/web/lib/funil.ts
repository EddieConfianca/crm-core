// Etapas de um funil arrumadas para o seletor de etapa (conversa, ficha...).
// Puro: sem React, sem I/O.

export type TipoEtapaFunil = 'aberta' | 'ganha' | 'perdida'

export interface EtapaFunil {
  id: string
  nome: string
  tipo: TipoEtapaFunil
  ordem: number
  cor?: string | null
}

export interface EtapasAgrupadas<E extends EtapaFunil = EtapaFunil> {
  /** Etapas em andamento, na ordem do funil. */
  abertas: E[]
  /** Primeira etapa de ganho (ex.: "Contrato assinado"), se houver. */
  ganha: E | null
  /** Etapas de perda, na ordem; "desqualificar" usa a primeira. */
  perdidas: E[]
}

export function agruparEtapas<E extends EtapaFunil>(etapas: readonly E[]): EtapasAgrupadas<E> {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem)
  return {
    abertas: ordenadas.filter((e) => e.tipo === 'aberta'),
    ganha: ordenadas.find((e) => e.tipo === 'ganha') ?? null,
    perdidas: ordenadas.filter((e) => e.tipo === 'perdida'),
  }
}

/**
 * Intensidade da bolinha da etapa aberta: a primeira é a mais clara e a última a mais forte,
 * para o funil ler como progresso. Retorna de 0.3 a 1.
 */
export function intensidadeDaEtapa(indice: number, total: number): number {
  if (total <= 1) return 1
  const i = Math.min(Math.max(indice, 0), total - 1)
  return Math.round((0.3 + (0.7 * i) / (total - 1)) * 100) / 100
}

/** Motivo gravado na perda: "Motivo" ou "Motivo: observação". */
export function textoDoMotivo(motivo: string, observacao?: string | null): string {
  const m = motivo.trim()
  const o = (observacao ?? '').trim().replace(/\s+/g, ' ')
  if (!o) return m
  return m ? `${m}: ${o}` : o
}
