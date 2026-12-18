// Parte do instrumentation.ts que só roda no servidor Node: liga o agendador do bot
// (lembretes do follow-up). Fora dos testes.
import { iniciarAgendador } from './lib/bot/agendador'

if (!process.env.VITEST) iniciarAgendador()
