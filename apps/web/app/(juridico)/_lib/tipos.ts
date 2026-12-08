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

export type Origem = 'manual' | 'link' | 'whatsapp' | 'importacao'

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
