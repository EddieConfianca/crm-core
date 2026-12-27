// Sincronização do DJEN (E13): o agendador chama a cada minuto; só busca quem está sem busca há
// mais de 6 h ou pediu "Buscar agora". Grava pelo djen_registrar (autor "Bot" da conta).
import type { Supabase } from '../api/supabase'
import { buscarDatajud } from './datajud'
import { buscarDjen, periodoDaBusca } from './djen'

interface Monitorado {
  id: string
  contaId: string
  usuarioId: string
  nome: string
  oab: string
  uf: string
  ultimaSincronizacaoEm: string | null
  fusoHorario: string
}

function hojeNoFuso(fuso: string, agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora)
}

export async function sincronizarDjen(
  db: Supabase,
  opcoes: { buscar?: typeof fetch; agora?: Date; log?: Pick<Console, 'info' | 'error'> } = {},
): Promise<void> {
  const log = opcoes.log ?? console
  const r = await db.rpc('djen_monitorados')
  if (r.error) throw new Error(r.error.message)
  const lista = (r.data ?? []) as unknown as Monitorado[]
  for (const m of lista) {
    const base = {
      p_conta_id: m.contaId,
      p_usuario_id: m.usuarioId,
      p_advogado_id: m.id,
    }
    try {
      const { inicio, fim } = periodoDaBusca(
        m.ultimaSincronizacaoEm,
        hojeNoFuso(m.fusoHorario || 'America/Sao_Paulo', opcoes.agora),
      )
      const pubs = await buscarDjen({ oab: m.oab, uf: m.uf, inicio, fim }, opcoes.buscar)
      const g = await db.rpc('djen_registrar', { ...base, p_publicacoes: pubs })
      if (g.error) throw new Error(g.error.message)
      const res = g.data as { novas: number; repetidas: number }
      log.info(`[djen] OAB ${m.oab}/${m.uf}: ${res.novas} novas, ${res.repetidas} repetidas`)
    } catch (e) {
      const msg = (e as Error).message || 'Falha na busca'
      log.error(`[djen] OAB ${m.oab}/${m.uf}: ${msg}`)
      await db.rpc('djen_registrar', { ...base, p_publicacoes: [], p_erro: msg })
    }
  }
}

interface Pendente {
  id: string
  contaId: string
  usuarioId: string
  numero: string
}

/**
 * Andamento pelo DataJud: consulta os processos sem consulta há 20 h ou com "Atualizar agora".
 * Sem DATAJUD_CHAVE não faz nada (a tela avisa). Até 20 por ciclo, um de cada vez.
 */
export async function sincronizarDatajud(
  db: Supabase,
  opcoes: {
    chave?: string | null
    buscar?: typeof fetch
    log?: Pick<Console, 'info' | 'error'>
  } = {},
): Promise<void> {
  const chave = opcoes.chave === undefined ? process.env.DATAJUD_CHAVE?.trim() : opcoes.chave
  if (!chave) return
  const log = opcoes.log ?? console
  const r = await db.rpc('datajud_pendentes', { p_limite: 20 })
  if (r.error) throw new Error(r.error.message)
  for (const p of (r.data ?? []) as unknown as Pendente[]) {
    const base = { p_conta_id: p.contaId, p_usuario_id: p.usuarioId, p_processo_id: p.id }
    try {
      const dados = await buscarDatajud(p.numero, chave, opcoes.buscar)
      const g = await db.rpc('datajud_registrar', { ...base, p_dados: dados })
      if (g.error) throw new Error(g.error.message)
      log.info(`[datajud] ${p.numero}: ${(g.data as { novas: number }).novas} movimentos novos`)
    } catch (e) {
      const msg = (e as Error).message || 'Falha na consulta'
      log.error(`[datajud] ${p.numero}: ${msg}`)
      await db.rpc('datajud_registrar', { ...base, p_dados: null, p_erro: msg })
    }
  }
}
