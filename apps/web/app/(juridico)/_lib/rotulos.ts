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

/** Opções de origem do cadastro manual: indicação e outro ficam em `origemDetalhe`. */
export const OPCOES_ORIGEM = [
  { valor: 'manual', rotulo: 'Cadastro manual', origem: 'manual', detalhe: null },
  { valor: 'indicacao', rotulo: 'Indicação', origem: 'manual', detalhe: 'Indicação' },
  { valor: 'whatsapp', rotulo: 'Bot WhatsApp', origem: 'whatsapp', detalhe: null },
  { valor: 'link', rotulo: 'Link de captura', origem: 'link', detalhe: null },
  { valor: 'outro', rotulo: 'Outro', origem: 'manual', detalhe: 'Outro' },
] as const satisfies readonly {
  valor: string
  rotulo: string
  origem: Origem
  detalhe: string | null
}[]

export function textoOrigem(c: { origem: Origem; origemDetalhe: string | null }): string {
  return c.origemDetalhe || ORIGENS[c.origem]
}

export function opcaoDaOrigem(c: { origem: Origem; origemDetalhe: string | null }): string {
  const o = OPCOES_ORIGEM.find((x) => x.origem === c.origem && x.detalhe === c.origemDetalhe)
  return o?.valor ?? (c.origem === 'manual' ? 'outro' : c.origem)
}
