import type {
  CampoBpc,
  CampoMaternidade,
  CampoPlanejamento,
  RespostasMaternidade,
} from '@crmcore/regras'

/**
 * Código do passo em docs/roteiros.md para o campo que o motor pediu.
 * Só rótulo: quem decide o campo é o motor. M3/M6 e M4/M7 dependem do ramo (M1).
 */
const PASSO_MATERNIDADE: Record<CampoMaternidade, (r: RespostasMaternidade) => string> = {
  situacao: () => 'M1',
  dataPrevistaParto: () => 'M2',
  mesesGestacao: () => 'M2a',
  jaTrabalhouCarteira: (r) => (r.situacao === 'gestante' ? 'M3' : 'M6'),
  demissao: (r) => (r.situacao === 'gestante' ? 'M4' : 'M7'),
  trabalhavaNoNascimento: () => 'M7a',
  licencaPagaPelaEmpresa: () => 'M7b',
  saidaAntesDoNascimento: () => 'M7c',
  filhoAte5Anos: () => 'M5',
  dataNascimento: () => 'M5a',
  atividadeSemCarteira: () => 'M6a',
  recebeuSeguroDesemprego: () => 'PG',
  anosCarteira: () => 'PG',
}

const PASSO_BPC: Record<CampoBpc, string> = {
  familia: 'B1',
  rendaFamiliar: 'B2',
  rendaPorPartes: 'B2a',
  recebeBolsaFamilia: 'B3',
  temLaudo: 'B4',
}

export function passoMaternidade(campo: CampoMaternidade, r: RespostasMaternidade): string {
  return PASSO_MATERNIDADE[campo](r)
}

export function passoBpc(campo: CampoBpc): string {
  return PASSO_BPC[campo]
}

const PASSO_PLANEJAMENTO: Record<CampoPlanejamento, string> = {
  idade: 'P1',
  tempoContribuicao: 'P2',
  servidorPublico: 'P3',
}

export function passoPlanejamento(campo: CampoPlanejamento): string {
  return PASSO_PLANEJAMENTO[campo]
}
