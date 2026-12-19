'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { contraste, CORES_PRONTAS, COR_PADRAO, corValida, tema, variaveisDoTema } from '@/lib/tema'
import { cn } from '@/lib/utils'
import { Carregando } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useConta, useEu, type Conta } from '../../_lib/consultas'
import { LogoConta } from './logo-conta'

/**
 * Kit de Marca (visual de 18/12): logo e cor principal da conta. A cor vale para toda a equipe
 * (TemaDaConta aplica em todas as telas). Só o dono altera; a prévia mostra a cor antes de salvar.
 */
export function SecaoMarca() {
  const qc = useQueryClient()
  const conta = useConta()
  const dono = useEu().data?.usuario.papel === 'dono'
  const salva = conta.data?.corMarca ?? COR_PADRAO
  const [cor, setCor] = useState(salva)
  useEffect(() => setCor(salva), [salva])

  const t = useMemo(() => tema(cor), [cor])
  const leitura = Math.min(contraste(t.sobreMarca, t.escura), contraste(t.tinta, t.suave))
  const mudou = cor !== salva

  const salvar = useMutation({
    mutationFn: (nova: string | null) =>
      api<Conta>('/conta', { method: 'PATCH', body: { corMarca: nova } }),
    onSuccess: (c) => {
      qc.setQueryData(chaves.conta, c)
      toast.success('Cor da marca salva.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  if (conta.isPending) return <Carregando />

  const tons = [
    { nome: 'Principal', hex: t.marca },
    { nome: 'Escuro', hex: t.escura },
    { nome: 'Claro', hex: t.suave, borda: true },
    { nome: 'Texto', hex: t.tinta },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <div className="min-w-0 flex-[1_1_300px]">
          <h2 className="font-display text-[32px] leading-tight font-medium tracking-[-0.02em]">
            Kit de Marca
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Logo e cor do escritório. Valem para toda a equipe, em todas as telas do CRM.
          </p>
        </div>
        {dono && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={salvar.isPending || cor === COR_PADRAO}
              onClick={() => setCor(COR_PADRAO)}
            >
              Restaurar padrão
            </Button>
            <Button
              type="button"
              disabled={!mudou || salvar.isPending}
              onClick={() => salvar.mutate(cor === COR_PADRAO ? null : cor)}
            >
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        )}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-12">
        <section className="glass flex flex-col gap-4 rounded-[24px] px-6 py-5 xl:col-span-5">
          <h3 className="text-[15px] font-semibold">Logo</h3>
          <LogoConta logo={conta.data?.logo ?? null} dono={dono} />
        </section>

        <section className="glass flex flex-col gap-4 rounded-[24px] px-6 py-5 xl:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold">Cor principal</h3>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                leitura >= 4.5 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900',
              )}
            >
              {leitura >= 4.5 ? 'Leitura boa' : 'Leitura fraca'} ·{' '}
              {leitura.toFixed(1).replace('.', ',')}:1
            </span>
          </div>
          <div role="radiogroup" aria-label="Cor principal" className="flex flex-wrap gap-3">
            {CORES_PRONTAS.map(([nome, hex]) => {
              const marcada = cor === hex
              return (
                <button
                  key={hex}
                  type="button"
                  role="radio"
                  aria-checked={marcada}
                  disabled={!dono}
                  onClick={() => setCor(hex)}
                  className="flex w-[52px] flex-col items-center gap-2 text-xs text-foreground/80 disabled:cursor-not-allowed"
                >
                  <span
                    className={cn(
                      'flex size-12 items-center justify-center rounded-2xl',
                      marcada
                        ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                        : 'shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]',
                    )}
                    style={{ backgroundColor: hex }}
                  >
                    {marcada && (
                      <Check className="size-5" style={{ color: tema(hex).sobreMarca }} />
                    )}
                  </span>
                  {nome}
                </button>
              )
            })}
            <label
              className={cn(
                'flex w-14 flex-col items-center gap-1.5 text-xs text-foreground/80',
                dono ? 'cursor-pointer' : 'cursor-not-allowed',
              )}
            >
              <span
                className={cn(
                  'relative flex size-12 items-center justify-center overflow-hidden rounded-2xl bg-[conic-gradient(#ef4444,#f59e0b,#22c55e,#3b82f6,#8b5cf6,#ef4444)]',
                  !CORES_PRONTAS.some(([, h]) => h === cor) &&
                    'ring-2 ring-foreground ring-offset-2 ring-offset-card',
                )}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-white">
                  <Plus className="size-4 text-[#121216]" />
                </span>
                <input
                  type="color"
                  value={cor}
                  disabled={!dono}
                  aria-label="Escolher outra cor"
                  onChange={(e) =>
                    corValida(e.target.value) && setCor(e.target.value.toLowerCase())
                  }
                  className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </span>
              Outra
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5 border-t pt-3.5 sm:grid-cols-4">
            {tons.map((x) => (
              <div key={x.nome} className="flex flex-col gap-1">
                <span
                  className={cn('h-10 rounded-xl', x.borda && 'border')}
                  style={{ backgroundColor: x.hex }}
                />
                <span className="text-xs font-semibold">{x.nome}</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {x.hex.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            O CRM monta sozinho os tons claros e escuros a partir da cor, e escolhe texto branco ou
            grafite para manter a leitura.
          </p>
        </section>
      </div>

      <Previa estilo={variaveisDoTema(t) as React.CSSProperties} />

      {!dono && (
        <p className="text-[13px] text-muted-foreground">Só o dono da conta muda a marca.</p>
      )}
    </>
  )
}

/** Prévia com a cor escolhida (ainda não salva): botões, menu, conversa e gráfico. */
function Previa({ estilo }: { estilo: React.CSSProperties }) {
  return (
    <section className="glass flex flex-col gap-4 rounded-[24px] px-6 py-5" style={estilo}>
      <div className="flex items-center">
        <h3 className="text-[15px] font-semibold">Prévia</h3>
        <span className="ml-auto text-xs text-muted-foreground">Assim a cor aparece nas telas</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-secondary p-4">
          <span className="text-xs font-semibold text-muted-foreground">Botões e menu</span>
          <span className="flex items-center gap-1 rounded-full bg-card p-1 text-[13px]">
            <span className="rounded-full bg-foreground px-3 py-1.5 text-background">
              Conversas{' '}
              <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">
                3
              </span>
            </span>
            <span className="px-2.5 text-muted-foreground">Agenda</span>
          </span>
          <span className="vidro-marca flex h-10 items-center rounded-full px-5 text-sm font-medium">
            Cadastrar lead
          </span>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
            Reunião marcada · qua 9:00
          </span>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl bg-secondary p-4 text-[13px]">
          <span className="text-xs font-semibold text-muted-foreground">Conversa</span>
          <p className="max-w-[85%] self-start rounded-2xl rounded-bl-md border bg-card px-3 py-2">
            Quero saber da aposentadoria
          </p>
          <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-accent px-3 py-2">
            <span className="block text-[11px] font-semibold text-accent-foreground">Deyzi</span>
            Posso marcar uma conversa com o Dr. Antonio?
          </p>
          <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-[#121216] px-3 py-2 text-white">
            <span className="block text-[11px] font-semibold text-[var(--tinta-clara)]">
              Equipe
            </span>
            Oi! Sigo por aqui.
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
          <span className="text-xs font-semibold text-muted-foreground">Gráficos</span>
          <div className="flex h-20 items-end gap-1.5">
            {[45, 60, 40, 70].map((h, i) => (
              <span key={i} className="hachura flex-1 rounded-md" style={{ height: `${h}%` }} />
            ))}
            <span className="gradiente-marca h-[95%] flex-1 rounded-md" />
          </div>
          <span className="h-2 rounded-full bg-card">
            <span className="block h-full w-2/3 rounded-full bg-primary" />
          </span>
        </div>
      </div>
    </section>
  )
}
