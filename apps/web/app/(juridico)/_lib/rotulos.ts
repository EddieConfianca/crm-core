import type { Origem, Papel, StatusAtendimento, TipoTarefa } from './tipos'

// Rótulos da interface do jurídico (decisão de 06/12): tabelas e API mantêm os nomes do core.
// Contato → Cliente, Negócio → Atendimento, Serviço → Benefício, Atividade → Tarefa,
// Pipeline → Funil.

export const ORIGENS: Record<Origem, string> = {
  manual: 'Cadastro manual',
  whatsapp: 'Bot WhatsApp',
  link: 'Link de captura',
  importacao: 'Importação',
}

export const TIPOS_TAREFA: Record<TipoTarefa, string> = {
  tarefa: 'Tarefa',
  lembrete: 'Lembrete',
  ligacao: 'Ligação',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  reuniao: 'Reunião',
  outro: 'Outro',
}

export const PAPEIS: Record<Papel, string> = { dono: 'Dono', admin: 'Admin', membro: 'Membro' }

export const STATUS_ATENDIMENTO: Record<StatusAtendimento, string> = {
  aberto: 'Em aberto',
  ganho: 'Ganho',
  perdido: 'Perdido',
}

export const TIPOS_ETAPA = { aberta: 'Aberta', ganha: 'Ganha', perdida: 'Perdida' } as const

export const MOTIVOS_PERDA = [
  'Desqualificado pela triagem',
  'Não respondeu',
  'Escolheu outro escritório',
  'Desistiu',
  'Outro',
] as const
