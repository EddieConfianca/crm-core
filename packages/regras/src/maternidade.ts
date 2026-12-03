import { formatarData, lerDataISO, somarMeses, ultimoDiaDoMes, type DataISO } from './datas'
import {
  ANOS_CARTEIRA_PARA_ACRESCIMO,
  periodoDeGraca,
  type ResultadoPeriodoDeGraca,
} from './periodo-de-graca'
import { TAGS, type Desfecho, type ResultadoTriagem, type Tag } from './triagem'

/** Estimativa usada no M2a (decisão de 01/12): parto em hoje + (9 − meses de gestação) meses. */
export const DURACAO_GESTACAO_MESES = 9

/** Resposta de M4/M7 sobre a última demissão. */
export type RespostaDemissao =
  | { tipo: 'data'; data: DataISO }
  | { tipo: 'nao_informou' }
  /** "Avulso" no roteiro; no texto do bot, "trabalho sem registro" (ponto 6). */
  | { tipo: 'avulso' }
  | { tipo: 'nao_demitida' }

/** M6a: atividade na gestação de quem nunca trabalhou de carteira. */
export type AtividadeSemCarteira = 'mei' | 'autonoma' | 'rural' | 'nenhuma'

/** Respostas coletadas até agora. Campo ausente = ainda não perguntado. */
export interface RespostasMaternidade {
  /** M1 */
  situacao?: 'gestante' | 'nascido'
  /** M2. `'nao_sabe'` depois que o bot repetiu a pergunta sem resposta. */
  dataPrevistaParto?: DataISO | 'nao_sabe'
  /** M2a: meses de gestação hoje, inteiro de 0 a 9 */
  mesesGestacao?: number
  /** M5 */
  filhoAte5Anos?: boolean
  /** M5a: fato gerador do ramo nascido */
  dataNascimento?: DataISO
  /** M3 (gestante) ou M6 (nascido): já trabalhou de carteira? */
  jaTrabalhouCarteira?: boolean
  /** M6a */
  atividadeSemCarteira?: AtividadeSemCarteira
  /** M4 (gestante) ou M7 (nascido) */
  demissao?: RespostaDemissao
  /** M7a: a saída do M7 foi no dia do nascimento ou depois; trabalhava de carteira no nascimento? */
  trabalhavaNoNascimento?: boolean
  /** M7b: tirou a licença-maternidade e recebeu normalmente pela empresa? */
  licencaPagaPelaEmpresa?: boolean
  /**
   * M7c: saída do último emprego de carteira antes do nascimento. Se for no dia do
   * nascimento ou depois, o motor pede a mesma pergunta de novo.
   */
  saidaAntesDoNascimento?: DataISO
  /** PG, faixas de 24 e 36 meses */
  recebeuSeguroDesemprego?: boolean
  /** PG, faixas de 24 e 36 meses */
  anosCarteira?: number
}

export interface ParametrosMaternidade {
  /** Data de hoje, vinda de quem chama. O motor nunca lê o relógio. */
  hoje: DataISO
}

export type CampoMaternidade = keyof RespostasMaternidade

export type MotivoMaternidade =
  | 'sem_carteira_guia_inss'
  | 'sem_carteira_atividade_propria'
  /** M6a = nenhuma: sem vínculo com o INSS quando o bebê nasceu. */
  | 'sem_qualidade_segurada'
  | 'periodo_de_graca'
  | 'fora_do_periodo_de_graca'
  | 'demissao_nao_informada'
  | 'trabalho_sem_registro'
  | 'ainda_empregada'
  | 'gestante_ainda_empregada'
  | 'gestante_sem_data_demissao'
  | 'filho_acima_de_5_anos'
  /** Só no ramo gestante: demissão no dia da data prevista (ou estimada) do parto ou depois. */
  | 'demissao_apos_fato_gerador'
  /** M7b = sim: tirou a licença e a empresa pagou. */
  | 'licenca_ja_recebida'
  /** M7b = não: estava empregada no nascimento e a licença não foi paga. */
  | 'licenca_nao_paga'

export type ResultadoMaternidade = ResultadoTriagem<CampoMaternidade, MotivoMaternidade>

/**
 * Data provável do parto: hoje + (9 − meses) meses, no mesmo dia do mês
 * (ou no último dia, se o mês de destino for mais curto).
 */
export function estimarDataParto(hoje: DataISO, mesesGestacao: number): DataISO {
  const h = lerDataISO(hoje)
  if (
    !Number.isInteger(mesesGestacao) ||
    mesesGestacao < 0 ||
    mesesGestacao > DURACAO_GESTACAO_MESES
  ) {
    throw new RangeError(`mesesGestacao deve ser inteiro de 0 a 9: ${mesesGestacao}`)
  }
  const alvo = somarMeses(h, DURACAO_GESTACAO_MESES - mesesGestacao)
  return formatarData(alvo, Math.min(h.dia, ultimoDiaDoMes(alvo)))
}

const pergunta = (campo: CampoMaternidade): ResultadoMaternidade => ({ tipo: 'pergunta', campo })

const desfecho = (
  d: Desfecho,
  motivo: MotivoMaternidade,
  tags: Tag[],
  extra: { periodoDeGraca?: ResultadoPeriodoDeGraca } = {},
): ResultadoMaternidade => ({ tipo: 'desfecho', desfecho: d, motivo, tags, ...extra })

/**
 * Fluxo 1 de docs/roteiros.md: salário-maternidade.
 * Devolve a próxima pergunta necessária ou o desfecho.
 */
export function desfechoMaternidade(
  r: RespostasMaternidade,
  { hoje }: ParametrosMaternidade,
): ResultadoMaternidade {
  lerDataISO(hoje)
  if (r.situacao === undefined) return pergunta('situacao')
  return r.situacao === 'gestante' ? ramoGestante(r, hoje) : ramoNascido(r)
}

function ramoGestante(r: RespostasMaternidade, hoje: DataISO): ResultadoMaternidade {
  // M2 / M2a
  if (r.dataPrevistaParto === undefined) return pergunta('dataPrevistaParto')
  let dataParto: DataISO
  const tags: Tag[] = []
  if (r.dataPrevistaParto === 'nao_sabe') {
    if (r.mesesGestacao === undefined) return pergunta('mesesGestacao')
    dataParto = estimarDataParto(hoje, r.mesesGestacao)
    tags.push(TAGS.reabordarDataEstimada)
  } else {
    dataParto = r.dataPrevistaParto
  }

  // M3
  if (r.jaTrabalhouCarteira === undefined) return pergunta('jaTrabalhouCarteira')
  if (!r.jaTrabalhouCarteira) return desfecho('marcar_reuniao', 'sem_carteira_guia_inss', tags)

  // M4
  if (r.demissao === undefined) return pergunta('demissao')
  switch (r.demissao.tipo) {
    case 'data':
      return analisePeriodoDeGraca(r.demissao.data, dataParto, r, tags)
    case 'nao_demitida':
      return desfecho('orientar_empresa', 'gestante_ainda_empregada', tags)
    case 'nao_informou':
    case 'avulso':
      return desfecho('encaminhar_humano', 'gestante_sem_data_demissao', tags)
  }
}

function ramoNascido(r: RespostasMaternidade): ResultadoMaternidade {
  // M5
  if (r.filhoAte5Anos === undefined) return pergunta('filhoAte5Anos')
  if (!r.filhoAte5Anos) return desfecho('desqualificado', 'filho_acima_de_5_anos', [])

  // M5a
  if (r.dataNascimento === undefined) return pergunta('dataNascimento')
  lerDataISO(r.dataNascimento)

  // M6 / M6a
  if (r.jaTrabalhouCarteira === undefined) return pergunta('jaTrabalhouCarteira')
  if (!r.jaTrabalhouCarteira) {
    if (r.atividadeSemCarteira === undefined) return pergunta('atividadeSemCarteira')
    // Decisão de 02/12: sem carteira e sem atividade própria, não era segurada no nascimento.
    if (r.atividadeSemCarteira === 'nenhuma') {
      return desfecho('desqualificado', 'sem_qualidade_segurada', [])
    }
    return desfecho('marcar_reuniao', 'sem_carteira_atividade_propria', [])
  }

  // M7
  if (r.demissao === undefined) return pergunta('demissao')
  switch (r.demissao.tipo) {
    case 'nao_informou':
      return desfecho('desqualificado', 'demissao_nao_informada', [])
    case 'avulso':
      return desfecho('desqualificado', 'trabalho_sem_registro', [])
    case 'nao_demitida':
      return desfecho('desqualificado', 'ainda_empregada', [])
    case 'data':
      if (r.demissao.data >= r.dataNascimento) return saidaAposNascimento(r, r.dataNascimento)
      return analisePeriodoDeGraca(r.demissao.data, r.dataNascimento, r, [])
  }
}

/** M7a a M7c (decisão de 02/12): a última saída foi no dia do nascimento ou depois. */
function saidaAposNascimento(
  r: RespostasMaternidade,
  dataNascimento: DataISO,
): ResultadoMaternidade {
  // M7a
  if (r.trabalhavaNoNascimento === undefined) return pergunta('trabalhavaNoNascimento')
  if (r.trabalhavaNoNascimento) {
    // M7b
    if (r.licencaPagaPelaEmpresa === undefined) return pergunta('licencaPagaPelaEmpresa')
    return r.licencaPagaPelaEmpresa
      ? desfecho('desqualificado', 'licenca_ja_recebida', [])
      : desfecho('marcar_reuniao', 'licenca_nao_paga', [TAGS.licencaNaoPaga])
  }
  // M7c: a saída tem de ser antes do nascimento; senão, pergunta de novo.
  if (r.saidaAntesDoNascimento === undefined) return pergunta('saidaAntesDoNascimento')
  lerDataISO(r.saidaAntesDoNascimento)
  if (r.saidaAntesDoNascimento >= dataNascimento) return pergunta('saidaAntesDoNascimento')
  return analisePeriodoDeGraca(r.saidaAntesDoNascimento, dataNascimento, r, [])
}

/**
 * PG: tenta todas as respostas possíveis para o que ainda não foi perguntado.
 * Só pergunta seguro-desemprego ou anos de carteira quando a resposta muda o desfecho.
 */
function analisePeriodoDeGraca(
  dataDemissao: DataISO,
  dataFatoGerador: DataISO,
  r: RespostasMaternidade,
  tags: Tag[],
): ResultadoMaternidade {
  lerDataISO(dataDemissao)
  lerDataISO(dataFatoGerador)
  if (dataFatoGerador <= dataDemissao) {
    // Só chega aqui no ramo gestante; o ramo nascido trata o caso no M7a a M7c.
    return desfecho('encaminhar_humano', 'demissao_apos_fato_gerador', tags)
  }

  const seguros =
    r.recebeuSeguroDesemprego === undefined ? [false, true] : [r.recebeuSeguroDesemprego]
  const anos = r.anosCarteira === undefined ? [0, ANOS_CARTEIRA_PARA_ACRESCIMO] : [r.anosCarteira]

  const cenarios = seguros.flatMap((recebeuSeguroDesemprego) =>
    anos.map((anosCarteira) =>
      periodoDeGraca(dataDemissao, dataFatoGerador, { recebeuSeguroDesemprego, anosCarteira }),
    ),
  )

  if (cenarios.every((c) => c.mantemQualidade)) {
    const menor = cenarios.reduce((a, b) => (b.meses < a.meses ? b : a))
    return desfecho('marcar_reuniao', 'periodo_de_graca', tags, { periodoDeGraca: menor })
  }
  if (cenarios.every((c) => !c.mantemQualidade)) {
    return desfecho('desqualificado', 'fora_do_periodo_de_graca', tags)
  }
  return r.recebeuSeguroDesemprego === undefined
    ? pergunta('recebeuSeguroDesemprego')
    : pergunta('anosCarteira')
}
