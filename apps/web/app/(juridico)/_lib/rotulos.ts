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
  // Leads que chegam pelo bot (origemDoLead de @crmcore/juridico).
  {
    valor: 'meta_ads',
    rotulo: 'Meta Ads (tráfego pago)',
    origem: 'whatsapp',
    detalhe: 'Meta Ads (tráfego pago)',
  },
  {
    valor: 'whatsapp_organico',
    rotulo: 'WhatsApp (orgânico)',
    origem: 'whatsapp',
    detalhe: 'WhatsApp (orgânico)',
  },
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

// Roteiros do bot (chaves de roteiro_versao, seed da conta mestre): nome e forma curta da lista.
const ROTEIROS: Record<string, { nome: string; curto: string }> = {
  salario_maternidade: { nome: 'Salário-maternidade', curto: 'Maternidade' },
  bpc_loas: { nome: 'BPC/LOAS', curto: 'BPC' },
  auxilio_acidente: { nome: 'Auxílio-acidente', curto: 'Acidente' },
  beneficio_incapacidade: { nome: 'Benefício por incapacidade', curto: 'Incapacidade' },
  aposentadoria: { nome: 'Aposentadoria', curto: 'Aposentadoria' },
}

// Chaves de campo chegam sem acento (camelCase ou snake_case): devolve o acento das palavras comuns.
const ACENTOS: Record<string, string> = {
  mae: 'mãe',
  irmaos: 'irmãos',
  irmao: 'irmão',
  gestacao: 'gestação',
  contribuicao: 'contribuição',
  previdencia: 'previdência',
  beneficio: 'benefício',
  ultimo: 'último',
  ultima: 'última',
  periodo: 'período',
  numero: 'número',
  inicio: 'início',
  servico: 'serviço',
  ate: 'até',
  medico: 'médico',
  familia: 'família',
  salario: 'salário',
  auxilio: 'auxílio',
  credito: 'crédito',
  situacao: 'situação',
  demissao: 'demissão',
  carencia: 'carência',
  graca: 'graça',
  responsavel: 'responsável',
  criancas: 'crianças',
  crianca: 'criança',
}

/** "maeMoraJunto" ou "mae_mora_junto" → "Mãe mora junto". */
/** Rótulos dos campos que o bot grava na triagem (camposDaTriagem de @crmcore/juridico). */
const ROTULOS_TRIAGEM: Record<string, string> = {
  situacao: 'Situação',
  dataPrevistaParto: 'Data prevista do parto',
  mesesGestacao: 'Meses de gravidez',
  jaTrabalhouCarteira: 'Já trabalhou de carteira assinada',
  ultimaSaidaCarteira: 'Última saída de emprego com carteira',
  trabalhavaNoNascimento: 'Trabalhava de carteira no nascimento',
  licencaPagaPelaEmpresa: 'Licença-maternidade paga pela empresa',
  filhoAte5Anos: 'Filho com até 5 anos',
  dataNascimento: 'Data de nascimento do bebê',
  atividadeSemCarteira: 'Trabalho por conta própria na gravidez',
  recebeuSeguroDesemprego: 'Recebeu seguro-desemprego',
  anosCarteira: 'Anos de carteira assinada',
  saidaAntesDoNascimento: 'Saiu do emprego antes do nascimento',
  moramComACrianca: 'Quem mora com a criança',
  maisAlguemNaCasa: 'Mais alguém na casa',
  pessoasNaCasa: 'Pessoas na casa',
  rendaFamiliar: 'Renda da casa por mês',
  rendaPorPartes: 'Renda por partes',
}

/** Motivo do desfecho sem o código interno do motor de regras no fim ("... (sem_laudo)"). */
export function motivoLegivel(motivo: string): string {
  return motivo.replace(/\s*\([a-z0-9_]+\)\s*$/, '')
}

export function humanizar(chave: string): string {
  const conhecido = ROTULOS_TRIAGEM[chave]
  if (conhecido) return conhecido
  const t = chave
    .replace(/_/g, ' ')
    .replace(/([a-zà-ú0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map((p) => ACENTOS[p] ?? p)
    .join(' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function nomeRoteiro(chave: string | null, curto = false): string {
  if (!chave) return 'Triagem'
  const r = ROTEIROS[chave]
  return r ? (curto ? r.curto : r.nome) : humanizar(chave)
}

export const DESFECHOS = {
  em_andamento: 'Em triagem',
  reuniao: 'Qualificado',
  desqualificado: 'Desqualificado',
  humano: 'Com a equipe',
} as const

/** Triagem já terminou? Então a conversa mostra o resultado, não "Bot conduzindo". */
export function triagemConcluida(
  desfecho: string | null | undefined,
): desfecho is Exclude<keyof typeof DESFECHOS, 'em_andamento'> {
  return !!desfecho && desfecho !== 'em_andamento'
}

export const STATUS_CONVERSA = {
  bot: 'Bot conduzindo',
  humano: 'Com a equipe',
  encerrada: 'Encerrada',
} as const

/** Valor de um campo da triagem para leitura ("sim", "não", listas, datas AAAA-MM-DD). */
export function valorCampo(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'sim' : 'não'
  if (typeof v === 'number') return v.toLocaleString('pt-BR')
  if (typeof v === 'string') {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
    return d ? `${d[3]}/${d[2]}/${d[1]}` : v
  }
  if (Array.isArray(v)) return v.map(valorCampo).join(', ')
  return JSON.stringify(v)
}
