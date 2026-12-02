import { lerDataISO, type DataISO } from './datas'
import {
  ANOS_CARTEIRA_PARA_ACRESCIMO,
  periodoDeGraca,
  type ResultadoPeriodoDeGraca,
} from './periodo-de-graca'
import type { PontoEmAberto, ResultadoTriagem } from './triagem'

/** Resposta de M4/M7 sobre a demissão. */
export type RespostaDemissao =
  | { tipo: 'data'; data: DataISO }
  | { tipo: 'nao_informou' }
  /** "Avulso" no roteiro; no texto do bot, "trabalho sem registro" (ponto 6). */
  | { tipo: 'avulso' }
  | { tipo: 'nao_demitida' }

/** Respostas coletadas até agora. Campo ausente = ainda não perguntado. */
export interface RespostasMaternidade {
  /** M1 */
  situacao?: 'gestante' | 'nascido'
  /** M2 */
  dataPrevistaParto?: DataISO
  /** M3 */
  jaTrabalhouCarteira?: boolean
  /** M5 */
  filhoAte5Anos?: boolean
  /** M6 */
  trabalhavaCarteiraNaGestacao?: boolean
  /** M4 (gestante) ou M7 (nascido) */
  demissao?: RespostaDemissao
  /** Fato gerador do ramo nascido. O roteiro não tem passo que pergunte isso (lacuna nova). */
  dataNascimento?: DataISO
  /** PG, faixas de 24 e 36 meses */
  recebeuSeguroDesemprego?: boolean
  /** PG, faixas de 24 e 36 meses */
  anosCarteira?: number
}

export type CampoMaternidade = keyof RespostasMaternidade

export type MotivoMaternidade =
  | 'sem_carteira_guia_inss'
  | 'periodo_de_graca'
  | 'demissao_nao_informada'
  | 'trabalho_sem_registro'
  | 'ainda_empregada'
  | 'gestante_ainda_empregada'
  | 'gestante_sem_data_demissao'
  | 'sem_carteira_na_gestacao'
  | 'filho_acima_de_5_anos'
  | 'fora_do_periodo_de_graca'
  | 'demissao_apos_fato_gerador'

export type ResultadoMaternidade = ResultadoTriagem<CampoMaternidade, MotivoMaternidade>

const pergunta = (campo: CampoMaternidade): ResultadoMaternidade => ({ tipo: 'pergunta', campo })

const indefinido = (
  motivo: MotivoMaternidade,
  pontoEmAberto: PontoEmAberto,
): ResultadoMaternidade => ({ tipo: 'desfecho', desfecho: 'indefinido', motivo, pontoEmAberto })

const desfecho = (
  d: 'marcar_reuniao' | 'desqualificado',
  motivo: MotivoMaternidade,
): ResultadoMaternidade => ({ tipo: 'desfecho', desfecho: d, motivo })

/**
 * Fluxo 1 de docs/roteiros.md: salário-maternidade.
 * Devolve a próxima pergunta necessária ou o desfecho.
 */
export function desfechoMaternidade(r: RespostasMaternidade): ResultadoMaternidade {
  if (r.situacao === undefined) return pergunta('situacao')
  return r.situacao === 'gestante' ? ramoGestante(r) : ramoNascido(r)
}

function ramoGestante(r: RespostasMaternidade): ResultadoMaternidade {
  if (r.dataPrevistaParto === undefined) return pergunta('dataPrevistaParto') // M2
  if (r.jaTrabalhouCarteira === undefined) return pergunta('jaTrabalhouCarteira') // M3
  if (!r.jaTrabalhouCarteira) return desfecho('marcar_reuniao', 'sem_carteira_guia_inss')
  if (r.demissao === undefined) return pergunta('demissao') // M4

  switch (r.demissao.tipo) {
    case 'data':
      // Ponto 2: segue para PG com a data prevista do parto como fato gerador.
      return analisePeriodoDeGraca(r.demissao.data, r.dataPrevistaParto, r)
    case 'nao_demitida':
      return indefinido('gestante_ainda_empregada', 1)
    case 'nao_informou':
    case 'avulso':
      return indefinido('gestante_sem_data_demissao', 2)
  }
}

function ramoNascido(r: RespostasMaternidade): ResultadoMaternidade {
  if (r.filhoAte5Anos === undefined) return pergunta('filhoAte5Anos') // M5
  if (!r.filhoAte5Anos) return indefinido('filho_acima_de_5_anos', 5)
  if (r.trabalhavaCarteiraNaGestacao === undefined) return pergunta('trabalhavaCarteiraNaGestacao') // M6
  if (!r.trabalhavaCarteiraNaGestacao) return indefinido('sem_carteira_na_gestacao', 4)
  if (r.demissao === undefined) return pergunta('demissao') // M7

  switch (r.demissao.tipo) {
    case 'nao_informou':
      return desfecho('desqualificado', 'demissao_nao_informada')
    case 'avulso':
      return desfecho('desqualificado', 'trabalho_sem_registro')
    case 'nao_demitida':
      return desfecho('desqualificado', 'ainda_empregada')
    case 'data':
      if (r.dataNascimento === undefined) return pergunta('dataNascimento')
      return analisePeriodoDeGraca(r.demissao.data, r.dataNascimento, r)
  }
}

/**
 * PG: tenta todas as respostas possíveis para o que ainda não foi perguntado.
 * Só pergunta seguro-desemprego ou anos de carteira quando a resposta muda o desfecho.
 */
function analisePeriodoDeGraca(
  dataDemissao: DataISO,
  dataFatoGerador: DataISO,
  r: RespostasMaternidade,
): ResultadoMaternidade {
  lerDataISO(dataDemissao)
  lerDataISO(dataFatoGerador)
  if (dataFatoGerador <= dataDemissao) {
    return indefinido('demissao_apos_fato_gerador', 'demissao_apos_fato_gerador')
  }

  const seguros =
    r.recebeuSeguroDesemprego === undefined ? [false, true] : [r.recebeuSeguroDesemprego]
  const anos = r.anosCarteira === undefined ? [0, ANOS_CARTEIRA_PARA_ACRESCIMO] : [r.anosCarteira]

  const cenarios: ResultadoPeriodoDeGraca[] = seguros.flatMap((recebeuSeguroDesemprego) =>
    anos.map((anosCarteira) =>
      periodoDeGraca(dataDemissao, dataFatoGerador, { recebeuSeguroDesemprego, anosCarteira }),
    ),
  )

  if (cenarios.every((c) => c.mantemQualidade)) {
    const menor = cenarios.reduce((a, b) => (b.meses < a.meses ? b : a))
    return {
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      periodoDeGraca: menor,
    }
  }
  if (cenarios.every((c) => !c.mantemQualidade)) {
    return indefinido('fora_do_periodo_de_graca', 10)
  }
  return r.recebeuSeguroDesemprego === undefined
    ? pergunta('recebeuSeguroDesemprego')
    : pergunta('anosCarteira')
}
