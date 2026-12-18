'use client'

import { useQuery } from '@tanstack/react-query'
import { Plus, SquareCheck, SquareKanban, Users } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { LinhaTarefa } from '../../_componentes/linha-tarefa'
import {
  Avatar,
  Cabecalho,
  Carregando,
  linha,
  LinkTexto,
  Painel,
  SeloBeneficio,
  Vazio,
} from '../../_componentes/ui'
import { api, type Pagina } from '../../_lib/api'
import { chaves, useEu, useTarefas } from '../../_lib/consultas'
import { chaveDia, dataExtenso, diaRelativo, primeiroNome, saudacao } from '../../_lib/formato'
import { ORIGENS } from '../../_lib/rotulos'
import type { Atendimento, Cliente } from '../../_lib/tipos'

function Numero({
  href,
  rotulo,
  icone: Icone,
  valor,
  destaque = false,
}: {
  destaque?: boolean
  href: string
  rotulo: string
  icone: React.ComponentType<{ className?: string }>
  valor: number | undefined
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex flex-col gap-1.5 rounded-2xl px-5 py-[18px] outline-none hover:brightness-105 focus-visible:ring-[3px] focus-visible:ring-ring/50',
        destaque ? 'gradiente-marca shadow-[var(--marca-shadow)]' : 'glass',
      )}
    >
      <span
        className={cn(
          'flex items-center gap-2 text-sm',
          destaque ? 'text-white/85' : 'text-muted-foreground',
        )}
      >
        <Icone className="size-4" />
        {rotulo}
      </span>
      <strong className="text-[32px] leading-tight font-semibold">{valor ?? '—'}</strong>
    </Link>
  )
}

export function TelaInicio() {
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const agora = new Date()

  const clientes = useQuery({
    queryKey: [...chaves.clientes, 'ultimos'],
    queryFn: () =>
      api<Pagina<Cliente>>('/contatos', {
        query: { limit: 5, orderBy: 'criadoEm', order: 'desc' },
      }),
  })
  const abertos = useQuery({
    queryKey: [...chaves.atendimentos, 'total-abertos'],
    queryFn: () => api<Pagina<Atendimento>>('/negocios', { query: { status: 'aberto', limit: 1 } }),
  })
  const hoje = useTarefas({ vencimento: 'hoje', limit: 50 })
  const atrasadas = useTarefas({ vencimento: 'atrasadas', limit: 200 })

  const tarefas = hoje.data?.data ?? []
  // Atrasadas = vencidas antes de hoje (as de hoje já aparecem na lista).
  const diaDeHoje = chaveDia(agora, fuso)
  const nAtrasadas = (atrasadas.data?.data ?? []).filter(
    (t) => t.dataVencimento && chaveDia(new Date(t.dataVencimento), fuso) < diaDeHoje,
  ).length
  const pendentes = tarefas.filter((t) => !t.concluida).length

  return (
    <>
      <Cabecalho
        titulo={eu.data ? `${saudacao(agora, fuso)}, ${primeiroNome(eu.data.usuario.nome)}` : ' '}
        subtitulo={dataExtenso(agora, fuso)}
      >
        <Button asChild>
          <Link href="/clientes?novo=1">
            <Plus />
            Novo cliente
          </Link>
        </Button>
      </Cabecalho>

      <section
        aria-label="Resumo"
        className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5"
      >
        <Numero
          destaque
          href="/clientes"
          rotulo="Clientes"
          icone={Users}
          valor={clientes.data?.meta.total}
        />
        <Numero
          href="/atendimentos"
          rotulo="Em andamento na jornada"
          icone={SquareKanban}
          valor={abertos.data?.meta.total}
        />
        <Numero
          href="/tarefas"
          rotulo="Tarefas de hoje"
          icone={SquareCheck}
          valor={hoje.data ? pendentes : undefined}
        />
      </section>

      <div className="flex flex-wrap items-start gap-3.5">
        <Painel
          id="tarefas"
          className="min-w-0 flex-[3_1_420px]"
          titulo={
            <span className="flex items-center gap-2">
              Tarefas de hoje
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-foreground/80">
                {pendentes} pendentes
              </span>
            </span>
          }
          acoes={<LinkTexto href="/tarefas">Ver todas</LinkTexto>}
        >
          {hoje.isPending ? (
            <Carregando linhas={4} />
          ) : tarefas.length === 0 ? (
            <Vazio>Nenhuma tarefa para hoje.</Vazio>
          ) : (
            tarefas.map((t) => <LinhaTarefa key={t.id} tarefa={t} fuso={fuso} compacta soHora />)
          )}
          {nAtrasadas > 0 && (
            <LinkTexto
              href="/tarefas?aba=atrasadas"
              className="px-1 text-red-700 hover:text-red-800"
            >
              {nAtrasadas === 1 ? '1 tarefa atrasada' : `${nAtrasadas} tarefas atrasadas`}
            </LinkTexto>
          )}
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground">
            <Link href="/tarefas?nova=1">+ Nova tarefa</Link>
          </Button>
        </Painel>

        <Painel
          id="ultimos"
          className="min-w-0 flex-[2_1_320px]"
          titulo="Últimos clientes"
          acoes={<LinkTexto href="/clientes">Ver todos</LinkTexto>}
        >
          {clientes.isPending ? (
            <Carregando linhas={5} />
          ) : !clientes.data?.data.length ? (
            <Vazio>Nenhum cliente ainda.</Vazio>
          ) : (
            clientes.data.data.map((c) => (
              <Link
                key={c.id}
                href={`/clientes/${c.id}`}
                className={cn(linha, 'text-foreground hover:bg-secondary')}
              >
                <Avatar nome={c.nome} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <strong className="truncate text-sm font-semibold">{c.nome}</strong>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {c.servicos.map((s) => (
                      <SeloBeneficio key={s.id} nome={s.nome} cor={s.cor} />
                    ))}
                    <span className="text-xs text-muted-foreground">{ORIGENS[c.origem]}</span>
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {diaRelativo(c.criadoEm, fuso)}
                </span>
              </Link>
            ))
          )}
          <Button variant="outline" asChild className="mt-1">
            <Link href="/clientes?novo=1">+ Novo cliente</Link>
          </Button>
        </Painel>
      </div>
    </>
  )
}
