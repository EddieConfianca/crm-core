import { SALARIO_MINIMO_VIGENTE, type ConfigTriagem } from '@crmcore/juridico'
import type { DataISO } from '@crmcore/regras'

/** Parâmetros da simulação (os mesmos do bot do WhatsApp). */
export type ConfigDemo = ConfigTriagem

/** Data local do navegador no formato YYYY-MM-DD. */
export function dataLocalDeHoje(agora: Date = new Date()): DataISO {
  const d = (n: number) => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${d(agora.getMonth() + 1)}-${d(agora.getDate())}`
}

export const CONFIG: ConfigDemo = {
  // Na demo o nome é fixo aqui; no bot vem da conta (canal_whatsapp.nome_escritorio).
  nomeEscritorio: 'Colares Assessoria Jurídica',
  salarioMinimo: SALARIO_MINIMO_VIGENTE,
  // Para revisar um cenário com data fixa, troque por uma string, ex.: '2026-12-02'.
  hoje: dataLocalDeHoje(),
}
