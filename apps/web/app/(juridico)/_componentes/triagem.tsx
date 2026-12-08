'use client'

import { useQuery } from '@tanstack/react-query'
import { api, type Pagina } from '../_lib/api'
import { chaves } from '../_lib/consultas'
import { quando } from '../_lib/formato'
import { DESFECHOS, humanizar, nomeRoteiro, valorCampo } from '../_lib/rotulos'
import type { Conversa, ConversaResumo, Triagem } from '../_lib/tipos'
import { LinkTexto, Painel, Selo } from './ui'

// Triagem do bot: campos extraídos (sem dado sensível: esses ficam cifrados em dado_sensivel)
// e desfecho. Usada na caixa de conversas e na ficha do cliente.

const COR_DESFECHO: Record<Triagem['desfecho'], string> = {
  em_andamento: 'bg-accent text-accent-foreground',
  reuniao: 'bg-emerald-50 text-emerald-800',
  desqualificado: 'bg-slate-100 text-slate-700',
  humano: 'bg-orange-50 text-orange-800',
}

export function SeloDesfecho({ desfecho }: { desfecho: Triagem['desfecho'] }) {
  return <Selo className={COR_DESFECHO[desfecho]}>{DESFECHOS[desfecho]}</Selo>
}

export function CamposTriagem({ campos }: { campos: Record<string, unknown> }) {
  const itens = Object.entries(campos)
  if (!itens.length)
    return <p className="px-1 text-[13px] text-muted-foreground">Nenhuma resposta ainda.</p>
  return (
    <dl className="flex flex-col">
      {itens.map(([k, v]) => (
        <div
          key={k}
          className="flex justify-between gap-3 border-b border-slate-900/[0.06] py-[7px] text-[13px] last:border-0"
        >
          <dt className="text-muted-foreground">{humanizar(k)}</dt>
          <dd className="text-right font-semibold">{valorCampo(v)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Seção "Triagem do bot" da ficha do cliente. Some sem módulo Atendimento ou sem conversa. */
export function PainelTriagemCliente({ contatoId, fuso }: { contatoId: string; fuso?: string }) {
  const lista = useQuery({
    queryKey: [...chaves.conversas, { contatoId }],
    queryFn: () =>
      api<Pagina<ConversaResumo>>('/atendimento/conversas', { query: { contatoId, limit: 1 } }),
    retry: false,
  })
  const id = lista.data?.data[0]?.id
  const conversa = useQuery({
    queryKey: [...chaves.conversas, id],
    queryFn: () => api<Conversa>(`/atendimento/conversas/${id}`),
    enabled: !!id,
  })
  const c = conversa.data
  if (!c?.triagem) return null
  const t = c.triagem
  return (
    <Painel
      id="triagem"
      titulo={
        <span className="flex flex-wrap items-center gap-2">
          Triagem do bot <SeloDesfecho desfecho={t.desfecho} />
        </span>
      }
      acoes={<LinkTexto href={`/conversas?id=${c.id}`}>Ver conversa</LinkTexto>}
    >
      <p className="px-1 text-xs text-muted-foreground">
        Roteiro {nomeRoteiro(t.roteiro)} · regras {t.versaoRegras} · passo {t.etapaAtual} ·{' '}
        {quando(t.concluidaEm ?? t.criadoEm, fuso)}
      </p>
      {t.motivoDesfecho && (
        <p className="px-1 text-[13px]">
          <span className="text-muted-foreground">Motivo: </span>
          {t.motivoDesfecho}
        </p>
      )}
      <div className="rounded-[10px] border border-slate-900/[0.06] bg-field px-3 py-1">
        <CamposTriagem campos={t.campos} />
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Aviso LGPD:{' '}
        {c.consentimento
          ? c.consentimento.revogadoEm
            ? `revogado ${quando(c.consentimento.revogadoEm, fuso)}`
            : `aceito ${quando(c.consentimento.aceitoEm, fuso)}`
          : 'não registrado'}
      </p>
    </Painel>
  )
}
