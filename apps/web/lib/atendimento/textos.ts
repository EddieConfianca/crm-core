// Textos padrão (18/12): marcadores trocados na hora de usar. Puro, roda no servidor e na tela.

export interface VariaveisTexto {
  /** Nome do contato (lead). */
  nome: string
  /** Nome de quem está atendendo. */
  meuNome: string
  /** Nome do escritório (canal do WhatsApp ou da conta). */
  escritorio: string
}

export const MARCADORES = [
  { chave: '{primeiro_nome}', descricao: 'primeiro nome do lead' },
  { chave: '{nome}', descricao: 'nome completo do lead' },
  { chave: '{meu_nome}', descricao: 'seu primeiro nome' },
  { chave: '{escritorio}', descricao: 'nome do escritório' },
] as const

const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] ?? ''

/** Troca os marcadores; os desconhecidos ficam como estão. Nome vazio vira "tudo bem" sem nome. */
export function preencherTexto(texto: string, v: VariaveisTexto): string {
  const valores: Record<string, string> = {
    primeiro_nome: primeiro(v.nome),
    nome: v.nome.trim(),
    meu_nome: primeiro(v.meuNome),
    escritorio: v.escritorio.trim(),
  }
  return texto
    .replace(/\{(primeiro_nome|nome|meu_nome|escritorio)\}/g, (_, k: string) => valores[k] ?? '')
    .replace(/[ \t]+([,.!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}
