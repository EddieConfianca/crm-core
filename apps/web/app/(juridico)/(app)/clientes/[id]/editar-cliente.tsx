'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Star, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { AreaTexto, Campo, Selecao, Texto } from '../../../_componentes/campos'
import { api, mensagemDeErro } from '../../../_lib/api'
import { chaves, useResponsaveis } from '../../../_lib/consultas'
import { separarTelefone } from '../../../_lib/formato'
import { OPCOES_ORIGEM, opcaoDaOrigem } from '../../../_lib/rotulos'
import type { Cliente } from '../../../_lib/tipos'

const schema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(200),
  email: z.union([z.literal(''), z.email('E-mail inválido.')]),
  origem: z.string(),
  responsavelId: z.string(),
  observacoes: z.string().max(2000),
})
type Valores = z.infer<typeof schema>

export function EditarCliente({
  cliente,
  aberto,
  aoFechar,
}: {
  cliente: Cliente
  aberto: boolean
  aoFechar: () => void
}) {
  const qc = useQueryClient()
  const responsaveis = useResponsaveis()
  const [novoTel, setNovoTel] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const form = useForm<Valores>({
    resolver: zodResolver(schema),
    values: {
      nome: cliente.nome,
      email: cliente.email ?? '',
      origem: opcaoDaOrigem(cliente),
      responsavelId: cliente.responsavelId ?? '',
      observacoes: cliente.observacoes ?? '',
    },
  })
  const { errors, isSubmitting } = form.formState

  const atualizar = () => qc.invalidateQueries({ queryKey: chaves.clientes })

  async function salvar(v: Valores) {
    const o = OPCOES_ORIGEM.find((x) => x.valor === v.origem)
    try {
      await api(`/contatos/${cliente.id}`, {
        method: 'PATCH',
        body: {
          nome: v.nome,
          email: v.email || null,
          ...(o ? { origem: o.origem, origemDetalhe: o.detalhe } : {}),
          responsavelId: v.responsavelId || null,
          observacoes: v.observacoes || null,
        },
      })
      await atualizar()
      toast.success('Cliente atualizado.')
      aoFechar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    }
  }

  async function telefone(acao: () => Promise<unknown>) {
    setOcupado(true)
    try {
      await acao()
      await atualizar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Sheet open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <SheetContent
        variant="glass"
        showCloseButton={false}
        className="m-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] gap-0 rounded-2xl p-0 sm:max-w-[480px]"
      >
        <div className="flex items-center px-5 pt-5 pb-3">
          <SheetTitle className="text-lg font-semibold">Editar cliente</SheetTitle>
          <SheetDescription className="sr-only">Dados e telefones do cliente</SheetDescription>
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
          id="form-editar-cliente"
          onSubmit={form.handleSubmit(salvar)}
          noValidate
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pb-4"
        >
          <Campo rotulo="Nome completo" htmlFor="e-nome" obrigatorio erro={errors.nome?.message}>
            <Texto id="e-nome" {...form.register('nome')} />
          </Campo>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-medium text-slate-700">Telefones</legend>
            {cliente.telefones.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-lg border bg-field px-3 py-1.5 text-sm"
              >
                <span className="flex-1">{t.formatado}</span>
                {t.principal ? (
                  <span className="text-xs text-muted-foreground">principal</span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={ocupado}
                    aria-label={`Tornar ${t.formatado} principal`}
                    onClick={() =>
                      telefone(() =>
                        api(`/contatos/${cliente.id}/telefones/${t.id}/principal`, {
                          method: 'POST',
                        }),
                      )
                    }
                  >
                    <Star />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={ocupado}
                  aria-label={`Remover ${t.formatado}`}
                  onClick={() =>
                    telefone(() =>
                      api(`/contatos/${cliente.id}/telefones/${t.id}`, { method: 'DELETE' }),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Texto
                aria-label="Novo telefone"
                placeholder="(DDD) 9XXXX-XXXX"
                inputMode="tel"
                value={novoTel}
                onChange={(e) => setNovoTel(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                disabled={ocupado || !novoTel.trim()}
                onClick={() => {
                  const t = separarTelefone(novoTel)
                  if (!t) {
                    toast.error('Telefone com DDD, ex.: (92) 99123-4567.')
                    return
                  }
                  telefone(async () => {
                    await api(`/contatos/${cliente.id}/telefones`, { body: t })
                    setNovoTel('')
                  })
                }}
              >
                Adicionar
              </Button>
            </div>
          </fieldset>

          <Campo rotulo="E-mail" htmlFor="e-email" erro={errors.email?.message}>
            <Texto id="e-email" type="email" {...form.register('email')} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Origem" htmlFor="e-origem">
              <Selecao id="e-origem" {...form.register('origem')}>
                {cliente.origem === 'importacao' && <option value="importacao">Importação</option>}
                {OPCOES_ORIGEM.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Responsável" htmlFor="e-resp">
              <Selecao id="e-resp" {...form.register('responsavelId')}>
                <option value="">Ninguém</option>
                {responsaveis.data?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>
          <Campo rotulo="Observações" htmlFor="e-obs">
            <AreaTexto id="e-obs" rows={4} {...form.register('observacoes')} />
          </Campo>
        </form>
        <div className="flex justify-end gap-2 border-t border-slate-900/[0.06] px-5 py-3">
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" form="form-editar-cliente" disabled={isSubmitting}>
            Salvar
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
