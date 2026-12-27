// Agendador do app (18/12): a cada minuto, manda os lembretes vencidos (follow-up) e busca as
// publicações do DJEN de quem está sem busca há 6 h ou pediu "Buscar agora" e o andamento dos
// processos no DataJud uma vez por dia ou com "Atualizar agora" (27/12). Um por
// processo do app, iniciado em instrumentation.ts. Falha num ciclo só vai para o log.
import { clienteServico } from '../api/supabase-servico'
import { sincronizarDatajud, sincronizarDjen } from '../processos/sincronizar'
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
  let buscandoDjen = false
  const cicloDjen = async () => {
    if (buscandoDjen) return
    buscandoDjen = true
    try {
      await sincronizarDjen(clienteServico())
    } catch (e) {
      console.error(`[agendador] DJEN: ${(e as Error).message}`)
    }
    try {
      await sincronizarDatajud(clienteServico())
    } catch (e) {
      console.error(`[agendador] DataJud: ${(e as Error).message}`)
    } finally {
      buscandoDjen = false
    }
  }
  setInterval(() => {
    void ciclo()
    void cicloDjen()
  }, MINUTO_MS).unref()
}
