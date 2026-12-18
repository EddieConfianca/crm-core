// Agendador do bot (18/12): a cada minuto, manda os lembretes vencidos (follow-up). Um por
// processo do app, iniciado em instrumentation.ts. Falha num ciclo só vai para o log.
import { botDoProcesso } from './processo'

const MINUTO_MS = 60_000
let iniciado = false

export function iniciarAgendador(): void {
  if (iniciado) return
  iniciado = true
  let rodando = false
  const ciclo = async () => {
    if (rodando) return
    rodando = true
    try {
      await botDoProcesso().bot.followUps()
    } catch (e) {
      console.error(`[agendador] follow-up: ${(e as Error).message}`)
    } finally {
      rodando = false
    }
  }
  setInterval(() => void ciclo(), MINUTO_MS).unref()
}
