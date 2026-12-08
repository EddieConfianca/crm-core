'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { AreaTexto, Campo, Selecao, Texto } from '../../_componentes/campos'
import { EscolhaBeneficios } from '../../_componentes/escolha-beneficios'
import {
  EscolhaFunil,
  etapaEscolhida,
  lerValor,
  type ValorFunil,
} from '../../_componentes/escolha-funil'
import { api, ErroApi, mensagemDeErro } from '../../_lib/api'
import { chaves, useBeneficios, useEu, useFunis, useResponsaveis } from '../../_lib/consultas'
import { separarTelefone } from '../../_lib/formato'
import { OPCOES_ORIGEM } from '../../_lib/rotulos'
import type { Atendimento, Cliente } from '../../_lib/tipos'

const schema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(200),
  telefones: z
    .array(
      z.object({
        numero: z
          .string()
          .refine((v) => separarTelefone(v) !== null, 'Telefone com DDD, ex.: (92) 99123-4567.'),
      }),
    )
    .min(1),
  principal: z.number().int().min(0),
  email: z.union([z.literal(''), z.email('E-mail inválido.')]),
  origem: z.string(),
  responsavelId: z.string(),
  observacoes: z.string().max(2000),
  abrirAtendimento: z.boolean(),
  beneficios: z.array(z.string()),
})

type Valores = z.infer<typeof schema>

export function NovoCliente({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const router = useRouter()
  const qc = useQueryClient()
  const eu = useEu()
  const responsaveis = useResponsaveis()
  const beneficios = useBeneficios(true)
  const funis = useFunis()
  const [funil, setFunil] = useState<ValorFunil>({ pipelineId: '', etapaId: '', valor: '' })

  const form = useForm<Valores>({
    resolver: zodResolver(schema),
    defaultValues: {
      nome: '',
      telefones: [{ numero: '' }],
      principal: 0,
      email: '',
      origem: 'manual',
      responsavelId: '',
      observacoes: '',
      abrirAtendimento: true,
      beneficios: [],
    },
  })
  const tels = useFieldArray({ control: form.control, name: 'telefones' })
  const { errors, isSubmitting } = form.formState
  const abrir = form.watch('abrirAtendimento')
  const principal = form.watch('principal')

  function fechar() {
    form.reset()
    setFunil({ pipelineId: '', etapaId: '', valor: '' })
    aoFechar()
  }

  async function salvar(v: Valores) {
    const valor = lerValor(funil.valor)
    if (v.abrirAtendimento && valor === undefined) {
      toast.error('Valor estimado inválido.')
      return
    }
    const origem = OPCOES_ORIGEM.find((o) => o.valor === v.origem) ?? OPCOES_ORIGEM[0]
    let cliente: Cliente
    try {
      cliente = await api<Cliente>('/contatos', {
        body: {
          nome: v.nome,
          email: v.email || null,
          origem: origem.origem,
          origemDetalhe: origem.detalhe,
          responsavelId: v.responsavelId || eu.data?.usuario.id || null,
          observacoes: v.observacoes || null,
          telefones: v.telefones.map((t, i) => ({
            ...separarTelefone(t.numero)!,
            principal: i === v.principal,
          })),
        },
      })
    } catch (e) {
      if (e instanceof ErroApi && e.code === 'CONFLITO') {
        form.setError('telefones', { message: mensagemDeErro(e) })
      } else toast.error(mensagemDeErro(e))
      return
    }

    // Um atendimento por benefício marcado (ou um sem benefício).
    if (v.abrirAtendimento) {
      const destino = etapaEscolhida(funil, funis.data)
      const lista = v.beneficios.length ? v.beneficios : [null]
      try {
        for (const servicoId of lista) {
          await api<Atendimento>('/negocios', {
            body: {
              contatoId: cliente.id,
              servicoId,
              ...destino,
              valor,
              responsavelId: v.responsavelId || undefined,
            },
          })
        }
      } catch (e) {
        toast.error(`Cliente salvo, mas o atendimento não abriu: ${mensagemDeErro(e)}`)
      }
    }
    qc.invalidateQueries({ queryKey: chaves.clientes })
    qc.invalidateQueries({ queryKey: chaves.atendimentos })
    toast.success('Cliente salvo.')
    fechar()
    router.push(`/clientes/${cliente.id}`)
  }

  return (
    <Sheet open={aberto} onOpenChange={(a) => !a && fechar()}>
      <SheetContent
        variant="glass"
        className="m-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] gap-0 rounded-2xl p-0 sm:max-w-[480px]"
        showCloseButton={false}
      >
        <div className="flex items-center gap-2 px-5 pt-5 pb-3">
          <SheetTitle className="text-lg font-semibold">Novo cliente</SheetTitle>
          <SheetDescription className="sr-only">Cadastro manual de cliente</SheetDescription>
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            onClick={fechar}
            aria-label="Fechar"
          >
            <X />
          </Button>
        </div>
        <form
          id="form-novo-cliente"
          onSubmit={form.handleSubmit(salvar)}
          noValidate
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pb-4"
        >
          <Campo rotulo="Nome completo" htmlFor="f-nome" obrigatorio erro={errors.nome?.message}>
            <Texto id="f-nome" placeholder="Nome do cliente" autoFocus {...form.register('nome')} />
          </Campo>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-medium text-slate-700">
              Telefones <span className="text-red-700">*</span>
            </legend>
            {tels.fields.map((f, i) => (
              <div key={f.id} className="flex items-center gap-2">
                <Texto
                  aria-label={`Telefone ${i + 1}`}
                  placeholder="(DDD) 9XXXX-XXXX"
                  inputMode="tel"
                  aria-invalid={!!errors.telefones?.[i]?.numero}
                  {...form.register(`telefones.${i}.numero`)}
                />
                <label className="flex items-center gap-1.5 text-[13px] whitespace-nowrap text-slate-700">
                  <input
                    type="radio"
                    name="principal"
                    checked={principal === i}
                    onChange={() => form.setValue('principal', i)}
                    className="accent-primary"
                  />
                  Principal
                </label>
                {i > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remover telefone"
                    onClick={() => {
                      tels.remove(i)
                      if (principal >= i) form.setValue('principal', Math.max(0, principal - 1))
                    }}
                  >
                    <X />
                  </Button>
                )}
              </div>
            ))}
            {errors.telefones?.map?.((e, i) =>
              e?.numero ? (
                <span key={i} role="alert" className="text-xs text-destructive">
                  Telefone {i + 1}: {e.numero.message}
                </span>
              ) : null,
            )}
            {errors.telefones?.message && (
              <span role="alert" className="text-xs text-destructive">
                {errors.telefones.message}
              </span>
            )}
            <button
              type="button"
              onClick={() => tels.append({ numero: '' })}
              className="self-start text-[13px] font-medium text-primary hover:text-primary-hover"
            >
              + Adicionar telefone
            </button>
            <span className="text-xs text-muted-foreground">
              DDD obrigatório. O CRM avisa se o número já existir, com ou sem o 9º dígito.
            </span>
          </fieldset>

          <Campo rotulo="E-mail" htmlFor="f-email" erro={errors.email?.message}>
            <Texto
              id="f-email"
              type="email"
              placeholder="nome@exemplo.com"
              {...form.register('email')}
            />
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Origem" htmlFor="f-origem">
              <Selecao id="f-origem" {...form.register('origem')}>
                {OPCOES_ORIGEM.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Responsável" htmlFor="f-resp">
              <Selecao id="f-resp" {...form.register('responsavelId')}>
                <option value="">{eu.data ? `${eu.data.usuario.nome} (eu)` : 'Eu'}</option>
                {responsaveis.data
                  ?.filter((m) => m.id !== eu.data?.usuario.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
              </Selecao>
            </Campo>
          </div>

          <Campo rotulo="Observações" htmlFor="f-obs">
            <AreaTexto
              id="f-obs"
              rows={3}
              placeholder="Como chegou, o que precisa, combinados"
              {...form.register('observacoes')}
            />
          </Campo>

          <div className="flex flex-col gap-3 rounded-xl border border-slate-900/[0.06] bg-field p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                {...form.register('abrirAtendimento')}
              />
              Abrir atendimento agora
            </label>
            {abrir && (
              <>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-[13px] font-medium text-slate-700">
                    Benefícios de interesse
                  </legend>
                  <Controller
                    control={form.control}
                    name="beneficios"
                    render={({ field }) => (
                      <EscolhaBeneficios
                        beneficios={beneficios.data ?? []}
                        marcados={field.value}
                        aoMudar={field.onChange}
                      />
                    )}
                  />
                  <span className="text-xs text-muted-foreground">
                    Abre um atendimento para cada benefício marcado.
                  </span>
                </fieldset>
                <div className="grid grid-cols-2 gap-3">
                  <EscolhaFunil valor={funil} aoMudar={setFunil} prefixo="novo" />
                </div>
              </>
            )}
          </div>
        </form>
        <div className="flex justify-end gap-2 border-t border-slate-900/[0.06] px-5 py-3">
          <Button variant="outline" onClick={fechar}>
            Cancelar
          </Button>
          <Button type="submit" form="form-novo-cliente" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar cliente'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
