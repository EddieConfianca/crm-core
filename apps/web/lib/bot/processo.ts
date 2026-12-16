// Um bot e uma fila por processo do app (a espera e a fila por conversa ficam em memória),
// compartilhados pelo webhook da Evolution (WhatsApp) e pelo da Meta (Instagram e Facebook).

import { AgendaDaDeyzi } from '../agenda/deyzi'
import { clienteGoogle, googleConfigurado, lerConfigGoogle } from '../agenda/google'
import { clienteServico } from '../api/supabase-servico'
import { Bot } from './bot'
import { lerConfigBot, metaConfigurada } from './config'
import { clienteEvolution } from './evolution'
import { Fila } from './fila'
import { clienteGroq } from './groq'
import { clienteMeta } from './meta'

let atual: { bot: Bot; fila: Fila } | null = null

export function botDoProcesso(): { bot: Bot; fila: Fila } {
  if (atual) return atual
  const config = lerConfigBot()
  const db = clienteServico()
  const google = lerConfigGoogle()
  const bot = new Bot({
    db,
    agenda: googleConfigurado(google)
      ? new AgendaDaDeyzi({ db, google: clienteGoogle(google), chaveCifra: config.chaveCifra })
      : null,
    evolution: clienteEvolution(config),
    meta: metaConfigurada(config.meta) ? clienteMeta(config.meta) : null,
    ia: clienteGroq(config),
    config,
  })
  const fila = new Fila(
    config.esperaMs,
    (conversaId) => bot.processar(conversaId),
    (conversaId, e) =>
      console.error(`[bot] falha na conversa ${conversaId}: ${(e as Error).message}`),
  )
  atual = { bot, fila }
  return atual
}
