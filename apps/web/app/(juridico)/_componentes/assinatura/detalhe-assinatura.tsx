'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Download, Link2, PenLine, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Chip, Opcional, botaoContorno, botaoGrafite } from '@/components/assinatura/pecas'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useConta } from '../../_lib/consultas'
import { quando } from '../../_lib/formato'
import type { EnvioAssinatura } from '../../_lib/tipos'

// Acompanhamento de um envio (prancha "Assinatura · escritório", cartões da direita).

const FUSO = 'America/Manaus'

function curta(iso: string, fuso: string) {
  const p = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${v('day')}/${v('month')} ${v('hour')}:${v('minute')}`
}

interface Passo {
  titulo: string
  feito: { em: string; detalhe: string | null } | null
  pendente: string
}

export function passosDoEnvio(e: EnvioAssinatura, fuso = FUSO): Passo[] {
  const ev = (...tipos: string[]) => e.linha.find((l) => tipos.includes(l.tipo)) ?? null
  const enviado = ev('enviado')
  const aberto = ev('aberto')
  const codigo = ev('codigo_validado')
  const selfie = ev('selfie')
  const assinado = ev('concluido')
  const escritorio = ev('escritorio_assinou')
  const itens: Passo[] = [
    {
      titulo: enviado?.texto?.includes('WhatsApp') ? 'Enviado pela Deyzi' : 'Link criado',
      feito: enviado && { em: enviado.em, detalhe: enviado.detalhe },
      pendente: '',
    },
    {
      titulo: 'Aberto',
      feito: aberto && {
        em: aberto.em,
        detalhe: aberto.texto.replace(/^Link aberto · ?/, '') || null,
      },
      pendente: 'Cliente ainda não abriu',
    },
  ]
  if (e.opcoes.whatsapp || e.opcoes.email)
    itens.push({
      titulo: 'Código confirmado',
      feito: codigo && { em: codigo.em, detalhe: codigo.texto.match(/\((.+)\)/)?.[1] ?? null },
      pendente: 'Aguardando',
    })
  if (e.opcoes.selfie)
    itens.push({
      titulo: 'Selfie',
      feito: selfie && { em: selfie.em, detalhe: null },
      pendente: 'Aguardando',
    })
  itens.push({
    titulo: 'Assinado',
    feito: assinado && { em: assinado.em, detalhe: assinado.detalhe },
    pendente: 'Aguardando',
  })
  if (e.exigeEscritorio)
    itens.push({
      titulo: escritorio ? 'Escritório assinou' : 'Escritório assina',
      feito: escritorio && {
        em: escritorio.em,
        detalhe: escritorio.texto.replace(/^Assinado pelo escritório · ?/, '') || null,
      },
      pendente: assinado ? 'Aguardando o escritório' : 'Depois do cliente',
    })
  return itens.map((i) => ({
    ...i,
    feito: i.feito && {
      ...i.feito,
      detalhe: [curta(i.feito.em, fuso), i.feito.detalhe].filter(Boolean).join(' · '),
    },
  }))
}

export function LinhaDoTempo({ passos }: { passos: Passo[] }) {
  return (
    <ol className="flex flex-col">
      {passos.map((p, i) => (
        <li key={p.titulo} className="flex items-start gap-3">
          <div className="flex flex-col items-center">
            <span
              className={cn(
                'flex size-[26px] items-center justify-center rounded-full',
                p.feito
                  ? 'bg-[#DCFCE7] text-[#166534]'
                  : 'border border-dashed border-[#B9B8C4] bg-[#F4F3F7] text-[#8A8994]',
              )}
            >
              {p.feito && <Check className="size-3.5" strokeWidth={2.5} />}
            </span>
            {i < passos.length - 1 && <span className="h-[22px] w-0.5 bg-[#E7E6EC]" />}
          </div>
          <div className="pt-[3px]">
            <div className={cn('text-sm font-medium', !p.feito && 'text-[#8A8994]')}>
              {p.titulo}
            </div>
            <div className="text-xs text-[#6B6A75]">{p.feito ? p.feito.detalhe : p.pendente}</div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function SeloTipoAssinatura({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-[24px] border border-[#E7E6EC] bg-white p-[22px]',
        className,
      )}
    >
      <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[12px] bg-[#F4F3F7] text-[#55545E]">
        <ShieldCheck className="size-[18px]" />
      </span>
      <p className="text-[13px] leading-normal text-[#3F3E47]">
        <strong className="font-semibold text-[#121216]">Assinatura eletrônica avançada</strong>{' '}
        (Lei 14.063/2020 e MP 2.200-2, art. 10 §2). Evidências guardadas em cadeia de hash, com
        selfie, código e localização.{' '}
        <span className="text-[#6B6A75]">Selo ICP-Brasil: sem e-CNPJ configurado</span> <Opcional />
      </p>
    </div>
  )
}

export function DetalheAssinatura({ id, aoFechar }: { id: string | null; aoFechar: () => void }) {
  const qc = useQueryClient()
  const fuso = useConta().data?.fusoHorario ?? FUSO
  const q = useQuery({
    queryKey: [...chaves.assinaturas, 'envio', id],
    queryFn: () => api<EnvioAssinatura>(`/assinaturas/envelopes/${id}`),
    enabled: !!id,
    refetchInterval: (r) => (r.state.data?.status === 'assinado' ? false : 15_000),
  })
  const e = q.data
  const invalidar = () => qc.invalidateQueries({ queryKey: chaves.assinaturas })
  const assinar = useMutation({
    mutationFn: () => api(`/assinaturas/envelopes/${id}/assinar`, { body: {} }),
    onSuccess: () => {
      toast.success('Assinado. O PDF com o certificado foi para o cliente.')
      invalidar()
    },
    onError: (x) => toast.error(mensagemDeErro(x)),
  })
  const reenviar = useMutation({
    mutationFn: () =>
      api<{ link: string; enviadoPor: string | null }>(`/assinaturas/envelopes/${id}/reenviar`, {
        body: { enviar: true },
      }),
    onSuccess: async (r) => {
      if (!r.enviadoPor) {
        await navigator.clipboard?.writeText(r.link).catch(() => {})
        toast.success('Novo link copiado. Mande para o cliente.')
      } else toast.success('Novo link enviado pela Deyzi.')
      invalidar()
    },
    onError: (x) => toast.error(mensagemDeErro(x)),
  })
  const cancelar = useMutation({
    mutationFn: () => api(`/assinaturas/envelopes/${id}/cancelar`, { body: {} }),
    onSuccess: () => {
      toast.success('Envio cancelado. O link não abre mais.')
      invalidar()
    },
    onError: (x) => toast.error(mensagemDeErro(x)),
  })

  const pdf = `/api/v1/assinaturas/envelopes/${id}/pdf`
  const assinado = e?.status === 'assinado'
  const vencido = e?.status === 'expirado' || (e && new Date(e.expiraEm) < new Date() && !assinado)
  const podeReenviar = e && ['enviado', 'aberto', 'expirado'].includes(e.status)

  return (
    <Dialog open={!!id} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92vh] gap-5 overflow-y-auto !border-0 !bg-transparent p-0 !shadow-none sm:max-w-[780px]"
        onOpenAutoFocus={(x) => x.preventDefault()}
      >
        <div className="rounded-[24px] border border-[#E7E6EC] bg-white p-[22px] shadow-[0_30px_70px_-30px_rgba(18,18,22,.35)]">
          <div className="mb-1 flex items-center justify-between gap-3">
            <DialogTitle className="font-display text-lg font-semibold">
              {e?.titulo ?? 'Carregando…'}
            </DialogTitle>
            <div className="flex items-center gap-2">
              {e && <Chip tom={e.rotulo.tom}>{e.rotulo.texto}</Chip>}
              <button
                type="button"
                onClick={aoFechar}
                aria-label="Fechar"
                className="rounded-full p-1 text-[#6B6A75] hover:bg-[#F4F3F7]"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>
          <DialogDescription className="mb-[18px] text-xs text-[#6B6A75]">
            {e ? `${e.signatario} · enviado ${quando(e.criadoEm, fuso).toLowerCase()}` : ' '}
          </DialogDescription>
          {e && (
            <div className="flex flex-col gap-7 sm:flex-row">
              <div className="flex-1">
                <LinhaDoTempo passos={passosDoEnvio(e, fuso)} />
              </div>
              <div className="flex w-full flex-col gap-2.5 sm:w-[220px]">
                {e.exigeEscritorio && e.status === 'aguardando_escritorio' && (
                  <button
                    type="button"
                    className={cn(botaoGrafite, 'w-full')}
                    disabled={assinar.isPending}
                    onClick={() => assinar.mutate()}
                  >
                    <PenLine /> {assinar.isPending ? 'Assinando…' : 'Assinar como escritório'}
                  </button>
                )}
                <a className={cn(botaoContorno, 'w-full')} href={pdf}>
                  <Download /> Baixar PDF
                </a>
                <a
                  className={cn(
                    botaoContorno,
                    'w-full',
                    !assinado && 'pointer-events-none opacity-50',
                  )}
                  aria-disabled={!assinado}
                  href={`${pdf}?ver=1`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ShieldCheck /> Certificado
                </a>
                <button
                  type="button"
                  className={cn(botaoContorno, 'w-full')}
                  onClick={async () => {
                    await navigator.clipboard?.writeText(e.linkVerificacao ?? '').catch(() => {})
                    toast.success(`Link de verificação copiado (código ${e.codigoVerificacao}).`)
                  }}
                >
                  <Link2 /> Link de verificação
                </button>
                {!assinado && e.status !== 'aguardando_escritorio' && e.status !== 'cancelado' && (
                  <div className="mt-1 text-xs leading-normal text-[#6B6A75]">
                    {vencido
                      ? 'O link venceu. '
                      : `Link vence ${quando(e.expiraEm, fuso).toLowerCase()}. `}
                    {podeReenviar && (
                      <button
                        type="button"
                        className="font-medium text-accent-foreground hover:underline"
                        disabled={reenviar.isPending}
                        onClick={() => reenviar.mutate()}
                      >
                        Reenviar
                      </button>
                    )}
                    {' · '}
                    <button
                      type="button"
                      className="font-medium text-[#6B6A75] hover:underline"
                      disabled={cancelar.isPending}
                      onClick={() => cancelar.mutate()}
                    >
                      Cancelar envio
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        <SeloTipoAssinatura />
      </DialogContent>
    </Dialog>
  )
}
