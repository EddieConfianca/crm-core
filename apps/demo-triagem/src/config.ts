import type { DataISO } from '@crmcore/regras'

/**
 * Parâmetros da simulação. O motor de regras nunca lê o relógio nem a configuração:
 * tudo chega por argumento a partir daqui.
 */
export interface ConfigDemo {
  /** Nome com que o bot se apresenta e que aparece no topo da conversa. */
  nomeEscritorio: string
  /** Salário mínimo vigente, em centavos (2026: R$ 1.621,00). Atualizar todo janeiro. */
  salarioMinimo: number
  /** Data de hoje usada no M2a (estimativa do parto) e como limite dos campos de data. */
  hoje: DataISO
}

/** Data local do navegador no formato YYYY-MM-DD. */
export function dataLocalDeHoje(agora: Date = new Date()): DataISO {
  const d = (n: number) => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${d(agora.getMonth() + 1)}-${d(agora.getDate())}`
}

export const CONFIG: ConfigDemo = {
  nomeEscritorio: 'ColaresJur',
  salarioMinimo: 162_100,
  // Para revisar um cenário com data fixa, troque por uma string, ex.: '2026-12-02'.
  hoje: dataLocalDeHoje(),
}
