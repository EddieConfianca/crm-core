import {
  formatarData,
  formatarMes,
  lerDataISO,
  somarMeses,
  type DataISO,
  type MesISO,
} from './datas'

/*
 * Constantes da Lei 8.213/91, art. 15. Mudam só com mudança de lei;
 * valores que mudam com o tempo (salário mínimo) chegam por parâmetro.
 */

/** Art. 15, II: até 12 meses após a cessação das contribuições. */
export const MESES_GRACA_BASE = 12
/** Art. 15, § 2º: +12 meses para o desempregado (seguro-desemprego comprova). */
export const MESES_ACRESCIMO_DESEMPREGO = 12
/** Art. 15, § 1º: +12 meses com mais de 120 contribuições sem perda da qualidade. */
export const MESES_ACRESCIMO_120_CONTRIBUICOES = 12
/** 120 contribuições mensais, perguntadas ao cliente como "10 anos ou mais de carteira" (ponto 9). */
export const ANOS_CARTEIRA_PARA_ACRESCIMO = 10
/** Art. 15, § 4º: a perda ocorre no dia 16 do 2º mês após o fim do prazo. */
export const DIA_DA_PERDA = 16
export const MESES_ATE_A_PERDA = 2

export interface OpcoesPeriodoDeGraca {
  recebeuSeguroDesemprego: boolean
  anosCarteira: number
}

export interface ResultadoPeriodoDeGraca {
  /** 12, 24 ou 36 */
  meses: number
  /** Mês em que termina o período de graça. */
  fimDoPrazo: MesISO
  /** Primeiro dia sem qualidade de segurado. */
  dataPerda: DataISO
  /** Fato gerador antes de `dataPerda`. */
  mantemQualidade: boolean
}

/**
 * Calcula o período de graça a partir da última demissão e diz se o fato gerador
 * (nascimento ou parto previsto) ainda está dentro dele.
 *
 * Fato gerador antes ou no dia da demissão: estava empregada, mantém a qualidade.
 */
export function periodoDeGraca(
  dataUltimaDemissao: DataISO,
  dataFatoGerador: DataISO,
  { recebeuSeguroDesemprego, anosCarteira }: OpcoesPeriodoDeGraca,
): ResultadoPeriodoDeGraca {
  const demissao = lerDataISO(dataUltimaDemissao)
  lerDataISO(dataFatoGerador)
  if (!Number.isFinite(anosCarteira) || anosCarteira < 0) {
    throw new RangeError(`anosCarteira inválido: ${anosCarteira}`)
  }

  const meses =
    MESES_GRACA_BASE +
    (recebeuSeguroDesemprego ? MESES_ACRESCIMO_DESEMPREGO : 0) +
    (anosCarteira >= ANOS_CARTEIRA_PARA_ACRESCIMO ? MESES_ACRESCIMO_120_CONTRIBUICOES : 0)

  const fim = somarMeses(demissao, meses)
  const dataPerda = formatarData(somarMeses(fim, MESES_ATE_A_PERDA), DIA_DA_PERDA)

  return {
    meses,
    fimDoPrazo: formatarMes(fim),
    dataPerda,
    // Strings ISO válidas comparam na ordem do calendário.
    mantemQualidade: dataFatoGerador < dataPerda,
  }
}
