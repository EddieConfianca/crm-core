// Roda uma vez quando o servidor do Next sobe (não no navegador nem nos testes).
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.VITEST) return
  const { iniciarAgendador } = await import('./lib/bot/agendador')
  iniciarAgendador()
}
