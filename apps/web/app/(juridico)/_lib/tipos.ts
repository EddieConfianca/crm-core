// Formas das respostas da API v1 usadas pelas telas (camelCase, como a API devolve).

export type Papel = 'dono' | 'admin' | 'membro'

export interface Eu {
  usuario: { id: string; nome: string; email: string; papel: Papel }
  conta: { id: string; nome: string; slug: string; plano: string; fusoHorario: string }
  permissoes: Record<string, boolean>
}

export interface Telefone {
  id: string
  ddd: string | null
  telefone: string
  formatado: string
  original: string | null
  label: string
  principal: boolean
}

export interface Beneficio {
  id: string
  nome: string
  cor: string
  ativo?: boolean
  ordem?: number
}

export type Origem = 'manual' | 'link' | 'whatsapp' | 'importacao' | 'instagram' | 'facebook'

export interface Cliente {
  id: string
  nome: string
  email: string | null
  cargo: string | null
  origem: Origem
  origemDetalhe: string | null
  observacoes: string | null
  responsavelId: string | null
  criadoPor: string | null
  criadoEm: string
  atualizadoEm: string
  empresa: { id: string; nome: string } | null
  telefonePrincipal: Telefone | null
  telefones: Telefone[]
  servicos: Beneficio[]
  ultimaAtividade: string | null
}

export type TipoEtapa = 'aberta' | 'ganha' | 'perdida'

export interface Etapa {
  id: string
  pipelineId?: string
  nome: string
  tipo: TipoEtapa
  ordem: number
  cor?: string | null
  totalNegocios?: number
}

export interface Funil {
  id: string
  nome: string
  padrao: boolean
  ordem: number
  arquivado: boolean
  etapas?: Etapa[]
}

export type StatusAtendimento = 'aberto' | 'ganho' | 'perdido'

export interface Atendimento {
  id: string
  pipelineId: string
  valor: number | null
  moeda: string
  dataFechamentoPrevista: string | null
  status: StatusAtendimento
  motivoPerda: string | null
  observacoes: string | null
  responsavelId: string | null
  criadoPor: string | null
  criadoEm: string
  atualizadoEm: string
  contato: { id: string; nome: string } | null
  empresa: { id: string; nome: string } | null
  servico: Beneficio | null
  etapa: { id: string; nome: string; tipo: TipoEtapa; ordem: number } | null
}

export type TipoTarefa =
  'tarefa' | 'lembrete' | 'ligacao' | 'whatsapp' | 'email' | 'reuniao' | 'outro'

export interface Tarefa {
  id: string
  tipo: TipoTarefa
  titulo: string
  descricao: string | null
  contatoId: string | null
  negocioId: string | null
  dataVencimento: string | null
  /** Sem hora: vence no fim do dia. */
  diaInteiro?: boolean
  concluida: boolean
  concluidaEm: string | null
  resultado: string | null
  criadoPor: string | null
  criadoEm: string
  atualizadoEm: string
  contato?: { id: string; nome: string } | null
  negocio?: { id: string; servico: { id: string; nome: string; cor: string } | null } | null
  autor?: { id: string; nome: string } | null
}

export interface Nota {
  id: string
  conteudo: string
  contatoId: string | null
  negocioId: string | null
  criadoPor: string | null
  criadoEm: string
  atualizadoEm: string
  autor?: { id: string; nome: string } | null
}

export interface Membro {
  id: string
  nome: string
  email: string
  papel: Papel
  ativo: boolean
  sistema: boolean
}

export type StatusConversa = 'bot' | 'humano' | 'encerrada'
export type DesfechoTriagem = 'em_andamento' | 'reuniao' | 'desqualificado' | 'humano'

/** Linha da caixa de conversas (view conversa_resumo). */
export type CanalConversa = 'whatsapp' | 'instagram' | 'facebook'

export interface ConversaResumo {
  id: string
  contatoId: string
  canal: CanalConversa
  /** Só no WhatsApp. */
  numeroWhatsapp: string | null
  /** Última mensagem do cliente (janela de resposta do Instagram e do Facebook). */
  ultimaDoClienteEm: string | null
  /** Reunião no atendimento (Deyzi ou equipe): a próxima em aberto ou a última. */
  reuniaoEm: string | null
  status: StatusConversa
  assumidaPor: string | null
  assumidaEm: string | null
  encerradaEm: string | null
  criadoEm: string
  contatoNome: string
  assumidaPorNome: string | null
  ultimaConteudo: string | null
  ultimaTipo: TipoMensagem | null
  ultimaAutor: AutorMensagem | null
  ultimaEm: string
  triagemId: string | null
  triagemRoteiro: string | null
  triagemEtapa: string | null
  triagemDesfecho: DesfechoTriagem | null
}

export interface Triagem {
  id: string
  roteiro: string
  versaoRegras: string
  etapaAtual: string
  campos: Record<string, unknown>
  desfecho: DesfechoTriagem
  motivoDesfecho: string | null
  concluidaEm: string | null
  negocioId: string | null
  servico: { id: string; nome: string; cor: string } | null
  criadoEm: string
}

export interface Conversa extends ConversaResumo {
  triagem: Triagem | null
  /** Lembretes da Deyzi depois de devolver ao bot (follow-up ativo). */
  followUp: { enviados: number; total: number; proximoEm: string } | null
  consentimento: {
    id: string
    finalidade: string
    versaoTexto: string
    aceitoEm: string
    revogadoEm: string | null
  } | null
}

export type AutorMensagem = 'cliente' | 'bot' | 'humano'
export type TipoMensagem = 'texto' | 'audio' | 'imagem' | 'documento' | 'outro'

export interface Mensagem {
  id: string
  autor: AutorMensagem
  tipo: TipoMensagem
  conteudo: string | null
  midiaCaminho: string | null
  criadoEm: string
}

/** Publicação de diário oficial (E13). */
export interface Publicacao {
  id: string
  fontes: ('djen' | 'dje_am' | 'manual')[]
  disponibilizadaEm: string
  numeroProcesso: string | null
  tribunal: string | null
  orgao: string | null
  tipoComunicacao: string | null
  tipoDocumento: string | null
  classe: string | null
  meio: string | null
  link: string | null
  texto: string
  lidaEm: string | null
  criadoEm: string
  advogado: { id: string; nome: string; oab: string; uf: string } | null
  lidaPorUsuario: { id: string; nome: string } | null
  processo: {
    id: string
    numero: string
    negocio: {
      id: string
      contato: { id: string; nome: string } | null
      servico: { id: string; nome: string } | null
    } | null
  } | null
}

/** Advogado cujas publicações o escritório acompanha. */
export interface AdvogadoMonitorado {
  id: string
  nome: string
  oab: string
  uf: string
  ativo: boolean
  sincronizarAgora: boolean
  ultimaSincronizacaoEm: string | null
  ultimoErro: string | null
  criadoEm: string
}

/** Processo judicial (E13). */
export interface Processo {
  id: string
  numero: string
  tribunal: string | null
  orgao: string | null
  classe: string | null
  assunto: string | null
  dataAjuizamento: string | null
  consultarAgora: boolean
  consultadoEm: string | null
  atualizadoNaFonteEm: string | null
  ultimoErroConsulta: string | null
  criadoEm: string
  negocio: {
    id: string
    status: 'aberto' | 'ganho' | 'perdido'
    servico: { id: string; nome: string } | null
    etapa: { id: string; nome: string; tipo: TipoEtapa } | null
  } | null
  contato: { id: string; nome: string } | null
  ultimaMovimentacao?: { nome: string; dataHora: string } | null
}

export interface Movimentacao {
  id: string
  dataHora: string
  codigo: string | null
  nome: string
  complemento: string | null
}

export interface ProcessoDetalhe extends Processo {
  movimentacoes: Movimentacao[]
  publicacoes: Pick<
    Publicacao,
    | 'id'
    | 'fontes'
    | 'disponibilizadaEm'
    | 'tribunal'
    | 'orgao'
    | 'tipoComunicacao'
    | 'tipoDocumento'
    | 'texto'
    | 'link'
    | 'lidaEm'
  >[]
  datajudConfigurado: boolean
}

// ---------------------------------------------------------------- Assinatura (E9)

export type TipoDocumento = 'contrato' | 'procuracao' | 'declaracao'

export interface OpcoesAssinatura {
  whatsapp: boolean
  email: boolean
  selfie: boolean
  localizacao: boolean
  govbr: boolean
}

export interface ModeloAssinatura {
  tipo: TipoDocumento
  nome: string
  conteudo: string
  exigeEscritorio: boolean
  versao: number
  padrao: boolean
}

export interface PreviaAssinatura {
  titulo: string
  texto: string
  faltando: { campo: string; rotulo: string; digitavel: boolean }[]
  exigeEscritorio: boolean
  padrao: boolean
  preenchidos: string[]
  contato: { nome: string; whatsapp: string | null; email: string | null }
  emailConfigurado: boolean
  whatsappConfigurado: boolean
}

export interface EnvioAssinatura {
  id: string
  negocioId: string
  contatoId: string
  titulo: string
  tipo: TipoDocumento
  signatario: string
  status: 'enviado' | 'aberto' | 'aguardando_escritorio' | 'assinado' | 'expirado' | 'cancelado'
  rotulo: { texto: string; tom: 'marca' | 'ok' | 'alerta' | 'neutro' }
  exigeEscritorio: boolean
  opcoes: OpcoesAssinatura
  codigoVerificacao: string
  expiraEm: string
  criadoEm: string
  assinadoEm: string | null
  escritorioAssinouEm: string | null
  linha: { tipo: string; em: string; texto: string; detalhe: string | null }[]
  linkVerificacao?: string
}
