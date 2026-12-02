/**
 * Datas de calendário sem fuso: strings ISO 'YYYY-MM-DD'.
 * Nada de `new Date()` sem argumento nem fuso local: o resultado não pode depender de onde roda.
 */

/** Data de calendário no formato 'YYYY-MM-DD'. */
export type DataISO = string

/** Mês de calendário no formato 'YYYY-MM'. */
export type MesISO = string

export interface AnoMes {
  ano: number
  /** 1 a 12 */
  mes: number
}

const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/

/** Valida a data e devolve ano, mês e dia. Lança `RangeError` se a data não existir. */
export function lerDataISO(data: DataISO): AnoMes & { dia: number } {
  const m = FORMATO.exec(data)
  if (!m) throw new RangeError(`Data inválida (esperado YYYY-MM-DD): ${JSON.stringify(data)}`)
  const ano = Number(m[1])
  const mes = Number(m[2])
  const dia = Number(m[3])
  const utc = new Date(Date.UTC(ano, mes - 1, dia))
  if (utc.getUTCFullYear() !== ano || utc.getUTCMonth() !== mes - 1 || utc.getUTCDate() !== dia) {
    throw new RangeError(`Data inexistente: ${data}`)
  }
  return { ano, mes, dia }
}

export function somarMeses({ ano, mes }: AnoMes, meses: number): AnoMes {
  const total = ano * 12 + (mes - 1) + meses
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 }
}

const dois = (n: number) => String(n).padStart(2, '0')

export function formatarMes({ ano, mes }: AnoMes): MesISO {
  return `${ano}-${dois(mes)}`
}

export function formatarData({ ano, mes }: AnoMes, dia: number): DataISO {
  return `${ano}-${dois(mes)}-${dois(dia)}`
}

/** Último dia do mês (28 a 31). */
export function ultimoDiaDoMes({ ano, mes }: AnoMes): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}
