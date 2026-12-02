/** Deslocamento (ms) do fuso em relação a UTC num instante. */
function deslocamento(instante: number, fuso: string): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: fuso,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(instante))
      .map((p) => [p.type, p.value]),
  )
  const local = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour),
    Number(partes.minute),
    Number(partes.second),
  )
  return local - Math.floor(instante / 1000) * 1000
}

/** Início e fim (exclusivo) do dia corrente no fuso da conta, em ISO UTC. */
export function limitesDoDia(fuso: string, agora = Date.now()): { inicio: string; fim: string } {
  const local = new Date(agora + deslocamento(agora, fuso))
  const meiaNoiteLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  const inicio = meiaNoiteLocal - deslocamento(meiaNoiteLocal, fuso)
  const amanhaLocal = meiaNoiteLocal + 86_400_000
  const fim = amanhaLocal - deslocamento(amanhaLocal, fuso)
  return { inicio: new Date(inicio).toISOString(), fim: new Date(fim).toISOString() }
}
