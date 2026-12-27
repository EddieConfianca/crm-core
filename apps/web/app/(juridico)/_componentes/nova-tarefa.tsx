'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { api, mensagemDeErro, type Pagina } from '../_lib/api'
import { chaves } from '../_lib/consultas'
import { localParaIso } from '../_lib/formato'
import { TIPOS_TAREFA } from '../_lib/rotulos'
import type { Atendimento, TipoTarefa } from '../_lib/tipos'
import { BuscaCliente } from './busca-cliente'
import { Campo, Selecao, Texto } from './campos'

const schema = z.object({
  tipo: z.enum(Object.keys(TIPOS_TAREFA) as [TipoTarefa, ...TipoTarefa[]]),
  titulo: z.string().trim().min(1, 'Diga o que fazer.').max(200),
  vencimento: z.string(),
  diaInteiro: z.boolean(),
  cliente: z.object({ id: z.string(), nome: z.string() }).nullable(),
  negocioId: z.string(),
})

type Valores = z.infer<typeof schema>

/** Painel "Nova tarefa" do protótipo (Tarefas, fichas). */
export function NovaTarefa({
  aoFechar,
  cliente,
  negocioId,
}: {
  aoFechar: () => void
  cliente?: { id: string; nome: string } | null
  negocioId?: string
}) {
  const qc = useQueryClient()
  const form = useForm<Valores>({
    resolver: zodResolver(schema),
    defaultValues: {
      tipo: 'tarefa',
      titulo: '',
      vencimento: '',
      diaInteiro: false,
      cliente: cliente ?? null,
      negocioId: negocioId ?? '',
    },
  })
  const escolhido = form.watch('cliente')
  const atendimentos = useQuery({
    queryKey: [...chaves.atendimentos, 'do-cliente', escolhido?.id],
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', { query: { contatoId: escolhido!.id, limit: 50 } }),
    enabled: !!escolhido,
  })
  const { errors, isSubmitting } = form.formState

  async function criar(v: Valores) {
    try {
      await api('/atividades', {
        body: {
          tipo: v.tipo,
          titulo: v.titulo,
          // Dia inteiro: meio-dia local daquela data (o banco põe para 23:59 no fuso da conta).
          dataVencimento: localParaIso(
            v.diaInteiro && v.vencimento ? `${v.vencimento.slice(0, 10)}T12:00` : v.vencimento,
          ),
          diaInteiro: v.diaInteiro && !!v.vencimento,
          contatoId: v.cliente?.id ?? null,
          negocioId: v.negocioId || null,
        },
      })
      qc.invalidateQueries({ queryKey: chaves.tarefas })
      toast.success('Tarefa criada.')
      aoFechar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    }
  }

  return (
    <section
      aria-labelledby="t-nova-tarefa"
      className="glass flex flex-col gap-3 rounded-[24px] p-4"
    >
      <div className="flex items-center">
        <h2 id="t-nova-tarefa" className="text-base font-semibold">
          Nova tarefa
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={aoFechar}
          aria-label="Fechar"
        >
          <X />
        </Button>
      </div>
      <form
        onSubmit={form.handleSubmit(criar)}
        noValidate
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Campo rotulo="Tipo" htmlFor="nt-tipo">
          <Selecao id="nt-tipo" {...form.register('tipo')}>
            {Object.entries(TIPOS_TAREFA).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="O que fazer" htmlFor="nt-titulo" obrigatorio erro={errors.titulo?.message}>
          <Texto
            id="nt-titulo"
            placeholder="Ex.: pedir laudo atualizado"
            autoFocus
            {...form.register('titulo')}
          />
        </Campo>
        <Campo
          rotulo="Vencimento"
          htmlFor="nt-venc"
          ajuda={
            <label className="flex items-center gap-1.5">
              <input type="checkbox" {...form.register('diaInteiro')} /> Dia inteiro
            </label>
          }
        >
          <Texto
            id="nt-venc"
            type={form.watch('diaInteiro') ? 'date' : 'datetime-local'}
            {...form.register('vencimento')}
          />
        </Campo>
        <Campo rotulo="Cliente" htmlFor="nt-cliente">
          <Controller
            control={form.control}
            name="cliente"
            render={({ field }) => (
              <BuscaCliente
                id="nt-cliente"
                valor={field.value}
                aoMudar={(c) => {
                  field.onChange(c)
                  form.setValue('negocioId', '')
                }}
              />
            )}
          />
        </Campo>
        <Campo rotulo="Atendimento" htmlFor="nt-atend">
          <Selecao id="nt-atend" disabled={!escolhido} {...form.register('negocioId')}>
            <option value="">Nenhum</option>
            {atendimentos.data?.data.map((a) => (
              <option key={a.id} value={a.id}>
                {[a.servico?.nome ?? 'Atendimento', a.etapa?.nome].filter(Boolean).join(' · ')}
              </option>
            ))}
          </Selecao>
        </Campo>
        <div className="flex items-end justify-end gap-2">
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Criar tarefa
          </Button>
        </div>
      </form>
    </section>
  )
}
