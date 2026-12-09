// Espera para juntar mensagens seguidas e uma fila por conversa (nunca duas respostas da
// mesma conversa ao mesmo tempo). Em memória: o piloto roda um único processo do app.
// Mensagem que chegar enquanto o app reinicia é respondida junto com a próxima.

export class Fila {
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private correntes = new Map<string, Promise<void>>()

  constructor(
    private readonly esperaMs: number,
    private readonly trabalho: (chave: string) => Promise<void>,
    private readonly aoFalhar: (chave: string, e: unknown) => void = () => {},
  ) {}

  /** (Re)começa a espera da conversa; quando acabar sem mensagem nova, processa. */
  agendar(chave: string): void {
    const antes = this.timers.get(chave)
    if (antes) clearTimeout(antes)
    const t = setTimeout(() => {
      this.timers.delete(chave)
      void this.rodar(chave)
    }, this.esperaMs)
    t.unref?.()
    this.timers.set(chave, t)
  }

  /** Processa já, depois do que estiver rodando para a mesma conversa. */
  rodar(chave: string): Promise<void> {
    const anterior = this.correntes.get(chave) ?? Promise.resolve()
    const atual = anterior
      .then(() => this.trabalho(chave))
      .catch((e) => this.aoFalhar(chave, e))
      .finally(() => {
        if (this.correntes.get(chave) === atual) this.correntes.delete(chave)
      })
    this.correntes.set(chave, atual)
    return atual
  }

  /** Espera tudo terminar (testes). */
  async ociosa(): Promise<void> {
    while (this.timers.size || this.correntes.size) {
      await Promise.all([...this.correntes.values()])
      if (this.timers.size) await new Promise((r) => setTimeout(r, 10))
    }
  }
}
