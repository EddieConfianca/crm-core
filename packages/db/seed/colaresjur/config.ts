// Configuração da conta mestre ColaresJur (docs/alinhamento.md, "Configuração da conta ColaresJur").
// Só dado de configuração: nenhum dado pessoal real. E-mail do dono e WhatsApp vêm do ambiente.
//
// Nova triagem (novo roteiro do bot):
//   1. acrescente o roteiro em ROTEIROS (vira opção do campo `roteiro_triagem`);
//   2. acrescente em CAMPOS os campos que ela preenche (se forem novos);
//   3. rode `pnpm db:seed:colaresjur` de novo.
// O seed é aditivo: cria o que falta e acrescenta opções novas; não apaga nem renomeia o que a
// conta já tem (inclusive o que alguém editou pela tela).

export type TipoCampo = 'texto' | 'numero' | 'data' | 'booleano' | 'selecao'
export type TipoEtapa = 'aberta' | 'ganha' | 'perdida'

export interface Servico {
  nome: string
  cor: string
}

export interface Roteiro {
  /** Mesma chave de roteiro_versao.chave, triagem.roteiro e origem_detalhe (`bot:<chave>`). */
  chave: string
  servico: string
}

export interface Campo {
  nomeInterno: string
  label: string
  tipo: TipoCampo
  /** Só para seleção. `roteiro_triagem` recebe as opções de ROTEIROS. */
  opcoes?: string[]
}

export interface Etapa {
  nome: string
  tipo: TipoEtapa
}

export interface Pipeline {
  nome: string
  padrao: boolean
  etapas: Etapa[]
}

/**
 * Nome do escritório com que o bot do WhatsApp se apresenta ("assistente virtual da ...").
 * Gravado em canal_whatsapp.nome_escritorio só quando está vazio: depois, quem manda é o banco.
 */
export const NOME_ESCRITORIO = 'Colares Assessoria Jurídica'

/** Rótulo "Serviço" vira "Benefício" (configuracao_label). */
export const LABELS: Record<string, string> = { Servico: 'Benefício' }

export const SERVICOS: Servico[] = [
  { nome: 'Salário-maternidade', cor: '#DB2777' },
  { nome: 'BPC/LOAS', cor: '#2563EB' },
  { nome: 'Auxílio-acidente', cor: '#EA580C' },
  { nome: 'Benefício por incapacidade', cor: '#7C3AED' },
  { nome: 'Aposentadoria', cor: '#16A34A' },
  { nome: 'Planejamento previdenciário', cor: '#0891B2' },
]

export const ROTEIROS: Roteiro[] = [
  { chave: 'salario_maternidade', servico: 'Salário-maternidade' },
  { chave: 'bpc_loas', servico: 'BPC/LOAS' },
  { chave: 'auxilio_acidente', servico: 'Auxílio-acidente' },
  { chave: 'beneficio_incapacidade', servico: 'Benefício por incapacidade' },
  { chave: 'aposentadoria', servico: 'Aposentadoria' },
  { chave: 'planejamento_previdenciario', servico: 'Planejamento previdenciário' },
]

// CPF e dados de saúde NÃO entram aqui (CLAUDE.md, regra 6): ficam em dado_sensivel.
export const CAMPOS: Campo[] = [
  { nomeInterno: 'roteiro_triagem', label: 'Roteiro da triagem', tipo: 'selecao' },
  {
    nomeInterno: 'resultado_triagem',
    label: 'Resultado da triagem',
    tipo: 'selecao',
    opcoes: ['reuniao', 'desqualificado', 'humano'],
  },
  { nomeInterno: 'motivo_resultado', label: 'Motivo do resultado', tipo: 'texto' },
  { nomeInterno: 'data_parto', label: 'Data do parto ou nascimento', tipo: 'data' },
  { nomeInterno: 'data_ultima_demissao', label: 'Data da última demissão', tipo: 'data' },
  {
    nomeInterno: 'recebeu_seguro_desemprego',
    label: 'Recebeu seguro-desemprego',
    tipo: 'booleano',
  },
  { nomeInterno: 'anos_carteira', label: 'Anos de carteira', tipo: 'numero' },
  { nomeInterno: 'pessoas_na_casa', label: 'Pessoas na casa', tipo: 'numero' },
  { nomeInterno: 'renda_familiar_mensal', label: 'Renda familiar mensal', tipo: 'numero' },
  { nomeInterno: 'numero_beneficio', label: 'Número do benefício (NB)', tipo: 'texto' },
  { nomeInterno: 'numero_processo', label: 'Número do processo', tipo: 'texto' },
]

export const PIPELINES: Pipeline[] = [
  {
    nome: 'Comercial',
    padrao: true,
    etapas: [
      // Funil dos benefícios (Salário-maternidade, BPC/LOAS...): o benefício fica no
      // atendimento. Etapas que o bot usa (packages/juridico, ETAPA_DO_RESULTADO):
      // 1ª etapa: o bot abre o atendimento aqui quando identifica o assunto; quem abandona
      // a triagem no meio fica nela, com as respostas que deu.
      { nome: 'Triagem pelo bot', tipo: 'aberta' },
      // Resultado "humano": a equipe continua a conversa (09/12).
      { nome: 'Com a equipe', tipo: 'aberta' },
      // Resultado "reunião": para o advogado marcar a reunião.
      { nome: 'Qualificado', tipo: 'aberta' },
      { nome: 'Reunião agendada', tipo: 'aberta' },
      { nome: 'Contrato enviado', tipo: 'aberta' },
      { nome: 'Contrato assinado', tipo: 'ganha' },
      // Resultado "desqualificado": perdido, com o motivo do desfecho como motivo da perda.
      { nome: 'Desqualificado', tipo: 'perdida' },
      { nome: 'Não fechou', tipo: 'perdida' },
    ],
  },
  {
    nome: 'Operação',
    padrao: false,
    etapas: [
      { nome: 'Documentação', tipo: 'aberta' },
      { nome: 'Protocolado no INSS', tipo: 'aberta' },
      { nome: 'Em exigência', tipo: 'aberta' },
      { nome: 'Perícia agendada', tipo: 'aberta' },
      { nome: 'Ação judicial', tipo: 'aberta' },
      { nome: 'Concedido', tipo: 'ganha' },
      { nome: 'Encerrado sem êxito', tipo: 'perdida' },
    ],
  },
]

/**
 * O signup cria "Funil de Vendas" com 6 etapas genéricas. Na primeira rodada ele vira o
 * Comercial: pipeline e etapas são renomeados (negócios que já estejam nelas ficam onde estão).
 */
export const FUNIL_DO_SIGNUP = 'Funil de Vendas'
export const RENOMEAR_ETAPAS_DO_SIGNUP: Record<string, string> = {
  Novo: 'Triagem pelo bot',
  'Contato feito': 'Qualificado',
  Proposta: 'Reunião agendada',
  Negociação: 'Contrato enviado',
  Ganho: 'Contrato assinado',
  Perdido: 'Desqualificado',
}

/** Opções do campo `roteiro_triagem`, derivadas dos roteiros. */
export function camposComOpcoes(): Campo[] {
  return CAMPOS.map((c) =>
    c.nomeInterno === 'roteiro_triagem' ? { ...c, opcoes: ROTEIROS.map((r) => r.chave) } : c,
  )
}
