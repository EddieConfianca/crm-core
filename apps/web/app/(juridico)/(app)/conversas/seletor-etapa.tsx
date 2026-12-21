'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Check, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { agruparEtapas, intensidadeDaEtapa, textoDoMotivo } from '@/lib/funil'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import { chaves, useFunis } from '../../_lib/consultas'
import { primeiroNome } from '../../_lib/formato'
import { MOTIVOS_PERDA } from '../../_lib/rotulos'
import type { Atendimento, Conversa, Etapa } from '../../_lib/tipos'

const VERDE = '#16A34A'

/** Bolinha da etapa: cor própria da etapa ou a cor da marca, mais forte quanto mais avançada. */
function Bolinha({
  cor,
  forca,
  className,
}: {
  cor?: string | null
  forca: number
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('size-2.5 shrink-0 rounded-full', !cor && 'bg-primary', className)}
      style={cor ? { background: cor } : { opacity: forca }}
    />
  )
}

type Acao =
  { tipo: 'mover'; etapa: Etapa } | { tipo: 'ganhar' } | { tipo: 'perder'; motivo: string }

/**
 * Etapa do funil no topo da conversa: qualificar (mover de etapa), marcar contrato fechado
 * ou desqualificar com motivo. Sem atendimento ainda, escolher uma etapa cria o atendimento.
 */
export function SeletorEtapa({ conversa: c }: { conversa: Conversa }) {
  const qc = useQueryClient()
  const funis = useFunis()
  const [desqualificar, setDesqualificar] = useState(false)
  const [motivo, setMotivo] = useState<string>(MOTIVOS_PERDA[0])
  const [observacao, setObservacao] = useState('')

  // O atendimento da triagem; sem ele, o atendimento mais recente do cliente.
  const daTriagem = c.triagem?.negocioId ?? null
  const doCliente = useQuery({
    queryKey: [...chaves.atendimentos, 'do-contato', c.contatoId],
    enabled: !daTriagem,
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', { query: { contatoId: c.contatoId, limit: 1 } }).then(
        (r) => r.data[0] ?? null,
      ),
  })
  const negocioId = daTriagem ?? doCliente.data?.id ?? null
  const atend = useQuery({
    queryKey: [...chaves.atendimentos, 'ficha', negocioId],
    enabled: !!negocioId,
    queryFn: () => api<Atendimento>(`/negocios/${negocioId}`),
  })
  const a = negocioId ? atend.data : null

  const funil =
    funis.data?.find((f) => f.id === a?.pipelineId) ?? funis.data?.find((f) => f.padrao) ?? null
  const { abertas, ganha } = agruparEtapas(funil?.etapas ?? [])

  const acao = useMutation({
    mutationFn: async (p: Acao) => {
      let id = a?.id
      if (!id) {
        // Ainda sem atendimento: cria no funil padrão, já na etapa escolhida.
        const novo = await api<Atendimento>('/negocios', {
          body: {
            contatoId: c.contatoId,
            ...(funil ? { pipelineId: funil.id } : {}),
            ...(p.tipo === 'mover' ? { etapaId: p.etapa.id } : {}),
          },
        })
        if (p.tipo === 'mover') return novo
        id = novo.id
      }
      if (p.tipo === 'mover')
        return api<Atendimento>(`/negocios/${id}/mover`, { body: { etapaId: p.etapa.id } })
      if (p.tipo === 'ganhar') return api<Atendimento>(`/negocios/${id}/ganhar`, { body: {} })
      return api<Atendimento>(`/negocios/${id}/perder`, { body: { motivo: p.motivo } })
    },
    onSuccess: (n, p) => {
      qc.setQueryData([...chaves.atendimentos, 'ficha', n.id], n)
      qc.invalidateQueries({ queryKey: chaves.atendimentos })
      qc.invalidateQueries({ queryKey: chaves.clientes })
      qc.invalidateQueries({ queryKey: chaves.funis })
      qc.invalidateQueries({ queryKey: chaves.conversas })
      const nome = primeiroNome(c.contatoNome)
      if (p.tipo === 'perder') {
        setDesqualificar(false)
        setObservacao('')
        toast.success(`Atendimento de ${nome} desqualificado.`)
      } else if (p.tipo === 'ganhar') toast.success(`Contrato fechado com ${nome}.`)
      else toast.success(`Atendimento de ${nome} em ${p.etapa.nome}.`)
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  if (!funil || (negocioId && !a)) return null

  const atual = a?.etapa ?? null
  const indiceAtual = abertas.findIndex((e) => e.id === atual?.id)
  const corAtual =
    a?.status === 'ganho' ? VERDE : a?.status === 'perdido' ? 'var(--destructive)' : null
  const rotulo = !a ? 'Sem etapa' : (atual?.nome ?? 'Sem etapa')

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Etapa do funil: ${rotulo}`}
            disabled={acao.isPending}
            className="group flex h-10 max-w-[220px] items-center gap-2 rounded-full border bg-card pr-3 pl-3.5 text-[13px] font-semibold transition-colors hover:border-foreground/40 data-[state=open]:border-foreground disabled:opacity-60"
          >
            {a ? (
              <Bolinha
                cor={corAtual ?? (indiceAtual >= 0 ? abertas[indiceAtual]?.cor : null)}
                forca={indiceAtual >= 0 ? intensidadeDaEtapa(indiceAtual, abertas.length) : 1}
                className="size-2"
              />
            ) : (
              <span
                aria-hidden="true"
                className="size-2 rounded-full border border-dashed border-muted-foreground"
              />
            )}
            <span className="truncate">{acao.isPending ? 'Salvando…' : rotulo}</span>
            <ChevronDown className="size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={8}
          className="w-[300px] rounded-[20px] border bg-card p-2 shadow-[0_24px_60px_-16px_rgba(18,18,22,.28)]"
        >
          {a ? (
            <DropdownMenuLabel className="px-2.5 pt-2 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
              Etapa do funil · {funil.nome}
            </DropdownMenuLabel>
          ) : (
            <DropdownMenuLabel className="flex flex-col gap-0.5 px-2.5 pt-2 pb-2">
              <span className="text-[13px] font-semibold">Ainda sem atendimento</span>
              <span className="text-xs font-normal text-muted-foreground">
                Escolha a etapa para criar o atendimento agora.
              </span>
            </DropdownMenuLabel>
          )}
          {abertas.map((e, i) => {
            const eAtual = a?.status === 'aberto' && e.id === atual?.id
            return (
              <DropdownMenuItem
                key={e.id}
                disabled={eAtual}
                aria-checked={eAtual}
                role="menuitemradio"
                onSelect={() => acao.mutate({ tipo: 'mover', etapa: e })}
                className={cn(
                  'gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium data-[disabled]:opacity-100',
                  eAtual && 'bg-accent font-semibold text-foreground',
                )}
              >
                <Bolinha cor={e.cor} forca={intensidadeDaEtapa(i, abertas.length)} />
                <span className="truncate">{e.nome}</span>
                {eAtual && <Check className="ml-auto size-4 text-accent-foreground" />}
              </DropdownMenuItem>
            )
          })}
          <DropdownMenuSeparator className="mx-1 my-1.5" />
          {ganha && a && (
            <DropdownMenuItem
              disabled={a?.status === 'ganho'}
              onSelect={() => acao.mutate({ tipo: 'ganhar' })}
              className="items-start gap-2.5 rounded-xl px-2.5 py-2"
            >
              <Bolinha cor={VERDE} forca={1} className="mt-1.5" />
              <span className="flex flex-col">
                <span className="text-sm font-medium">{ganha.nome}</span>
                <span className="text-xs text-muted-foreground">
                  Marca o atendimento como ganho
                </span>
              </span>
              {a?.status === 'ganho' && <Check className="ml-auto size-4" />}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            disabled={a?.status === 'perdido'}
            onSelect={() => setDesqualificar(true)}
            className="items-start gap-2.5 rounded-xl px-2.5 py-2"
          >
            <Ban className="mt-0.5" />
            <span className="flex flex-col">
              <span className="text-sm font-medium">Desqualificar</span>
              <span className="text-xs text-muted-foreground">
                {a?.status === 'perdido' ? 'Já está fora do funil' : 'Pede o motivo'}
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={desqualificar} onOpenChange={setDesqualificar}>
        <DialogContent showCloseButton={false} className="gap-4 sm:max-w-[380px]">
          <div className="flex flex-col gap-1">
            <DialogTitle className="text-[15px] font-semibold">
              Desqualificar {primeiroNome(c.contatoNome)}?
            </DialogTitle>
            <DialogDescription className="text-[13px]">
              O atendimento sai do funil como perdido. A conversa continua aberta.
            </DialogDescription>
          </div>
          <form
            className="flex flex-col gap-4"
            onSubmit={(ev) => {
              ev.preventDefault()
              acao.mutate({ tipo: 'perder', motivo: textoDoMotivo(motivo, observacao) })
            }}
          >
            <div role="radiogroup" aria-label="Motivo" className="flex flex-wrap gap-2">
              {MOTIVOS_PERDA.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={motivo === m}
                  onClick={() => setMotivo(m)}
                  className={cn(
                    'h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors',
                    motivo === m
                      ? 'bg-foreground text-background'
                      : 'border bg-card hover:border-foreground/40',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Observação (opcional)
              <input
                value={observacao}
                onChange={(ev) => setObservacao(ev.target.value)}
                maxLength={500}
                className="h-10 rounded-[14px] bg-secondary px-3.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 text-[13px]"
                onClick={() => setDesqualificar(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                className="h-10 text-[13px]"
                disabled={acao.isPending}
              >
                {acao.isPending ? 'Salvando…' : 'Desqualificar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
