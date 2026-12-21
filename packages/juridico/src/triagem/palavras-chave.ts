/** Fluxos de triagem simulados. */
export type Fluxo = 'maternidade' | 'bpc' | 'planejamento'

const PALAVRAS: Record<Fluxo, RegExp> = {
  maternidade:
    /\b(maternidade|salario maternidade|gravida|gravidez|gestante|gestacao|bebe|nenem|parto|nasceu)\b/,
  bpc: /\b(autismo|autista|tea|espectro|bpc|loas)\b/,
  planejamento: /\b(planejamento|planejar|aposentar|aposentadoria|me aposentar)\b/,
}

/** Minúsculas e sem acento. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * B0 simplificado: escolhe o fluxo pela primeira mensagem, por palavra-chave.
 * Sem palavra conhecida, ou com palavras de mais de um fluxo, devolve `null` (o bot pede para escolher).
 */
export function detectarFluxo(texto: string): Fluxo | null {
  const t = normalizar(texto)
  const achados = (Object.keys(PALAVRAS) as Fluxo[]).filter((f) => PALAVRAS[f].test(t))
  return achados.length === 1 ? (achados[0] ?? null) : null
}
