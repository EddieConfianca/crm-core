import { rendaPorPessoa } from './renda'
import { TAGS, type ResultadoTriagem, type Tag } from './triagem'

/** Dias até o retorno de quem ainda não tem laudo (ponto 14, decisão de 01/12). */
export const RETORNO_SEM_LAUDO_DIAS = 60

/**
 * B1 guiado: quem mora com a criança (sem contar a própria criança).
 * Grupo familiar do art. 20, § 1º, da Lei 8.742 (e art. 4º do Decreto 6.214).
 * `outro` = mora junto mas não entra na conta (avó, tio, irmão casado...).
 */
export type MembroFamilia =
  | 'conjuge'
  | 'pai_mae'
  | 'padrasto_madrasta'
  | 'irmao_solteiro'
  | 'filho_solteiro'
  | 'enteado_solteiro'
  | 'menor_tutelado'
  | 'outro'

/** Máximo de pessoas na posição de pais; padrasto/madrasta só conta na ausência de um deles. */
export const MAXIMO_PAIS_NO_GRUPO = 2

export interface ParcelaRenda {
  origem: 'trabalho' | 'beneficio' | 'pensao'
  /** Centavos por mês */
  valor: number
}

/** B2a: renda perguntada por partes quando a pessoa não sabe o total. */
export type RendaPorPartes =
  { tipo: 'estimada'; parcelas: ParcelaRenda[] } | { tipo: 'nao_estimou' }

/** Respostas coletadas até agora. Campo ausente = ainda não perguntado. */
export interface RespostasBpc {
  /** B1 (pergunta guiada, ponto 12) */
  familia?: MembroFamilia[]
  /** B2: renda mensal da casa em centavos, com o Bolsa Família (ponto 11) */
  rendaFamiliar?: number | 'nao_sabe'
  /** B2a */
  rendaPorPartes?: RendaPorPartes
  /** B3: perguntado antes do desfecho de renda; gera a tag bpc_bolsa_familia */
  recebeBolsaFamilia?: boolean
  /** B4 */
  temLaudo?: boolean
}

export interface ParametrosBpc {
  /** Salário mínimo vigente, em centavos. */
  salarioMinimo: number
}

export type CampoBpc = keyof RespostasBpc

export type MotivoBpc =
  'renda_acima_do_limite' | 'renda_desconhecida' | 'sem_laudo' | 'renda_dentro_do_limite_com_laudo'

export type ResultadoBpc = ResultadoTriagem<CampoBpc, MotivoBpc>

/** Pessoas no grupo familiar: a criança mais os membros que a lei conta. */
export function tamanhoGrupoFamiliar(familia: readonly MembroFamilia[]): number {
  const n = (m: MembroFamilia) => familia.filter((x) => x === m).length
  const pais = Math.min(n('pai_mae') + n('padrasto_madrasta'), MAXIMO_PAIS_NO_GRUPO)
  return (
    1 +
    pais +
    n('conjuge') +
    n('irmao_solteiro') +
    n('filho_solteiro') +
    n('enteado_solteiro') +
    n('menor_tutelado')
  )
}

function somarParcelas(parcelas: readonly ParcelaRenda[]): number {
  return parcelas.reduce((total, p) => {
    if (!Number.isSafeInteger(p.valor) || p.valor < 0) {
      throw new RangeError(`Parcela de renda inválida: ${p.valor}`)
    }
    return total + p.valor
  }, 0)
}

/**
 * Fluxo 2 de docs/roteiros.md: BPC/LOAS criança autista (B1 a B4).
 * B0 (identificar o assunto) fica fora: é leitura da mensagem, não regra.
 */
export function desfechoBpc(r: RespostasBpc, { salarioMinimo }: ParametrosBpc): ResultadoBpc {
  // B1
  if (r.familia === undefined) return { tipo: 'pergunta', campo: 'familia' }

  // B2 / B2a
  if (r.rendaFamiliar === undefined) return { tipo: 'pergunta', campo: 'rendaFamiliar' }
  let renda: number | null
  if (r.rendaFamiliar === 'nao_sabe') {
    if (r.rendaPorPartes === undefined) return { tipo: 'pergunta', campo: 'rendaPorPartes' }
    renda = r.rendaPorPartes.tipo === 'estimada' ? somarParcelas(r.rendaPorPartes.parcelas) : null
  } else {
    renda = r.rendaFamiliar
  }

  // B3: antes do desfecho de renda, para a tag sair também em quem passa do limite
  if (r.recebeBolsaFamilia === undefined) return { tipo: 'pergunta', campo: 'recebeBolsaFamilia' }
  const tags: Tag[] = r.recebeBolsaFamilia ? [TAGS.bpcBolsaFamilia] : []

  if (renda === null) {
    return {
      tipo: 'desfecho',
      desfecho: 'encaminhar_humano',
      motivo: 'renda_desconhecida',
      tags: [...tags, TAGS.rendaDesconhecida],
    }
  }

  const pessoas = tamanhoGrupoFamiliar(r.familia)
  if (!rendaPorPessoa(renda, pessoas, salarioMinimo).dentroDoLimite) {
    return { tipo: 'desfecho', desfecho: 'desqualificado', motivo: 'renda_acima_do_limite', tags }
  }

  // B4
  if (r.temLaudo === undefined) return { tipo: 'pergunta', campo: 'temLaudo' }
  return r.temLaudo
    ? {
        tipo: 'desfecho',
        desfecho: 'marcar_reuniao',
        motivo: 'renda_dentro_do_limite_com_laudo',
        tags,
      }
    : {
        tipo: 'desfecho',
        desfecho: 'desqualificado',
        motivo: 'sem_laudo',
        tags,
        retornoEmDias: RETORNO_SEM_LAUDO_DIAS,
      }
}
