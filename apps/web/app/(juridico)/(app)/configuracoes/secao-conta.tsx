'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Campo, Selecao, Texto } from '../../_componentes/campos'
import { Carregando } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useEu } from '../../_lib/consultas'
import { TituloSecao } from './titulo-secao'

interface Conta {
  id: string
  nome: string
  slug: string
  plano: string
  fusoHorario: string
}

// Fusos do Brasil (IANA). O fuso da conta decide o "hoje" das tarefas e as horas da tela.
const FUSOS = [
  ['America/Manaus', 'Manaus (AM, RR, RO, MT, MS) · UTC−4'],
  ['America/Sao_Paulo', 'Brasília (SP, RJ, MG, Sul, GO, DF) · UTC−3'],
  ['America/Belem', 'Belém (PA, AP) · UTC−3'],
  ['America/Fortaleza', 'Fortaleza (CE, MA, PI, RN, PB) · UTC−3'],
  ['America/Recife', 'Recife (PE) · UTC−3'],
  ['America/Bahia', 'Salvador (BA) · UTC−3'],
  ['America/Maceio', 'Maceió (AL, SE) · UTC−3'],
  ['America/Araguaina', 'Araguaína (TO) · UTC−3'],
  ['America/Cuiaba', 'Cuiabá (MT) · UTC−4'],
  ['America/Campo_Grande', 'Campo Grande (MS) · UTC−4'],
  ['America/Porto_Velho', 'Porto Velho (RO) · UTC−4'],
  ['America/Boa_Vista', 'Boa Vista (RR) · UTC−4'],
  ['America/Rio_Branco', 'Rio Branco (AC) · UTC−5'],
  ['America/Noronha', 'Fernando de Noronha · UTC−2'],
] as const

const schema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do escritório.').max(120),
  fusoHorario: z.string().min(1),
})
type Valores = z.infer<typeof schema>

export function SecaoConta() {
  const qc = useQueryClient()
  const eu = useEu()
  const dono = eu.data?.usuario.papel === 'dono'
  const conta = useQuery({ queryKey: ['conta'], queryFn: () => api<Conta>('/conta') })
  const form = useForm<Valores>({
    resolver: zodResolver(schema),
    defaultValues: { nome: '', fusoHorario: 'America/Manaus' },
  })
  useEffect(() => {
    if (conta.data) form.reset({ nome: conta.data.nome, fusoHorario: conta.data.fusoHorario })
  }, [conta.data, form])

  const salvar = useMutation({
    mutationFn: (v: Valores) => api<Conta>('/conta', { method: 'PATCH', body: v }),
    onSuccess: (c) => {
      qc.setQueryData(['conta'], c)
      qc.invalidateQueries({ queryKey: chaves.eu })
      toast.success('Dados da conta salvos.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  if (conta.isPending) return <Carregando linhas={3} />
  const fusoAtual = conta.data?.fusoHorario
  const fusos = FUSOS.some(([v]) => v === fusoAtual)
    ? FUSOS
    : [...FUSOS, [fusoAtual ?? '', fusoAtual ?? ''] as const]

  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={form.handleSubmit((v) => salvar.mutate(v))}
      noValidate
    >
      <TituloSecao titulo="Conta" sub="Dados do escritório." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome" htmlFor="conta-nome" erro={form.formState.errors.nome?.message}>
          <Texto
            id="conta-nome"
            disabled={!dono}
            aria-invalid={!!form.formState.errors.nome}
            {...form.register('nome')}
          />
        </Campo>
        <Campo
          rotulo="Endereço curto (slug)"
          htmlFor="conta-slug"
          ajuda="Definido na criação da conta."
        >
          <Texto id="conta-slug" value={conta.data?.slug ?? ''} readOnly disabled />
        </Campo>
        <Campo
          rotulo="Fuso horário"
          htmlFor="conta-fuso"
          ajuda="Decide o “hoje” das tarefas e as horas mostradas."
        >
          <Selecao id="conta-fuso" disabled={!dono} {...form.register('fusoHorario')}>
            {fusos.map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Selecao>
        </Campo>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dono || salvar.isPending || !form.formState.isDirty}>
          {salvar.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
        {!dono && (
          <span className="text-[13px] text-muted-foreground">
            Só o dono da conta altera estes dados.
          </span>
        )}
      </div>
    </form>
  )
}
