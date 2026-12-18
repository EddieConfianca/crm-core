'use client'

import { Plus } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AbasVidro } from '../../_componentes/abas-vidro'
import { Selecao } from '../../_componentes/campos'
import { LinhaTarefa } from '../../_componentes/linha-tarefa'
import { NovaTarefa } from '../../_componentes/nova-tarefa'
import { Carregando, Vazio } from '../../_componentes/ui'
import { useEu, useTarefas } from '../../_lib/consultas'
import { chaveDia } from '../../_lib/formato'
import { TIPOS_TAREFA } from '../../_lib/rotulos'
import type { Tarefa } from '../../_lib/tipos'

const ABAS = [
  { id: 'hoje', nome: 'Hoje' },
  { id: 'atrasadas', nome: 'Atrasadas' },
  { id: 'proximas', nome: 'Próximas' },
  { id: 'concluidas', nome: 'Concluídas' },
] as const
type Aba = (typeof ABAS)[number]['id']

/** Aba de uma tarefa pendente pelo dia do vencimento no fuso da conta. Sem data: Próximas. */
function abaDe(t: Tarefa, hoje: string, fuso?: string): Aba {
  if (!t.dataVencimento) return 'proximas'
  const dia = chaveDia(new Date(t.dataVencimento), fuso)
  if (dia === hoje) return 'hoje'
  return dia < hoje ? 'atrasadas' : 'proximas'
}

export function TelaTarefas() {
  const router = useRouter()
  const caminho = usePathname()
  const busca = useSearchParams()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const [tipo, setTipo] = useState('')

  const aba = (ABAS.find((a) => a.id === busca.get('aba'))?.id ?? 'hoje') as Aba
  const nova = busca.get('nova') === '1'

  // Pendentes numa consulta só (repartidas por dia aqui); concluídas à parte, mais recentes.
  const pendentes = useTarefas({
    concluida: false,
    tipo: tipo || undefined,
    limit: 200,
    orderBy: 'dataVencimento',
    order: 'asc',
  })
  const concluidas = useTarefas({
    concluida: true,
    tipo: tipo || undefined,
    limit: 50,
    orderBy: 'concluidaEm',
    order: 'desc',
  })

  const hoje = chaveDia(new Date(), fuso)
  const grupos: Record<Aba, Tarefa[]> = { hoje: [], atrasadas: [], proximas: [], concluidas: [] }
  for (const t of pendentes.data?.data ?? []) grupos[abaDe(t, hoje, fuso)].push(t)
  grupos.concluidas = concluidas.data?.data ?? []
  const contagem: Record<Aba, number | undefined> = {
    hoje: pendentes.data ? grupos.hoje.length : undefined,
    atrasadas: pendentes.data ? grupos.atrasadas.length : undefined,
    proximas: pendentes.data ? grupos.proximas.length : undefined,
    concluidas: concluidas.data?.meta.total,
  }

  function irPara(params: Record<string, string | null>) {
    const p = new URLSearchParams(busca.toString())
    for (const [k, v] of Object.entries(params)) {
      if (v === null) p.delete(k)
      else p.set(k, v)
    }
    const s = p.toString()
    router.replace(s ? `${caminho}?${s}` : caminho, { scroll: false })
  }

  const lista = grupos[aba]
  const carregando = aba === 'concluidas' ? concluidas.isPending : pendentes.isPending

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.02em]">
          Tarefas
        </h1>
        <AbasVidro
          rotulo="Filtrar tarefas"
          ativa={aba}
          aoEscolher={(id) => irPara({ aba: id === 'hoje' ? null : id })}
          abas={ABAS.map((a) => ({
            id: a.id,
            conteudo: (
              <>
                {a.nome}{' '}
                <span
                  className={cn(
                    'text-xs',
                    a.id === 'atrasadas' && contagem.atrasadas
                      ? 'text-red-700'
                      : 'text-muted-foreground',
                  )}
                >
                  {contagem[a.id] ?? ''}
                </span>
              </>
            ),
          }))}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Selecao
            aria-label="Tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="w-auto"
          >
            <option value="">Tipo</option>
            {Object.entries(TIPOS_TAREFA).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Selecao>
          <Button onClick={() => irPara({ nova: '1' })}>
            <Plus />
            Nova tarefa
          </Button>
        </div>
      </header>

      {nova && <NovaTarefa aoFechar={() => irPara({ nova: null })} />}

      <section
        aria-label="Lista de tarefas"
        className="glass flex flex-col gap-2 rounded-[24px] p-4"
      >
        {carregando ? (
          <Carregando linhas={5} />
        ) : lista.length === 0 ? (
          <Vazio>Nada aqui. Bom trabalho.</Vazio>
        ) : (
          lista.map((t) => <LinhaTarefa key={t.id} tarefa={t} fuso={fuso} />)
        )}
      </section>
    </>
  )
}
