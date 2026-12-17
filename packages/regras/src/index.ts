/**
 * Motor de regras de triagem.
 *
 * Funções puras, sem I/O: nada de rede, banco, relógio ou variáveis de ambiente.
 * Parâmetros que mudam com o tempo (salário mínimo, limites) chegam por argumento.
 */
export const VERSAO_REGRAS = '0.6.0'

export type { DataISO, MesISO } from './datas'
export * from './periodo-de-graca'
export * from './renda'
export * from './triagem'
export * from './maternidade'
export * from './bpc'
export * from './planejamento'
