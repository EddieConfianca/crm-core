'use client'

import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, MessageCircle } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Historico } from '../../../_componentes/historico'
import { LinhaTarefa } from '../../../_componentes/linha-tarefa'
import { NovaTarefa } from '../../../_componentes/nova-tarefa'
import { NovoAtendimento } from '../../../_componentes/novo-atendimento'
import {
  Avatar,
  Carregando,
  linha,
  Painel,
  Selo,
  SeloBeneficio,
  Vazio,
} from '../../../_componentes/ui'
import { api, ErroApi, type Pagina } from '../../../_lib/api'
import { PainelTriagemCliente } from '../../../_componentes/triagem'
import { chaves, useEu, useNomeDoUsuario } from '../../../_lib/consultas'
import { diaMes, linkWhatsapp, moeda, primeiroNome, quando } from '../../../_lib/formato'
import { STATUS_ATENDIMENTO, textoOrigem } from '../../../_lib/rotulos'
import type { Atendimento, Cliente, Tarefa } from '../../../_lib/tipos'
import { EditarCliente } from './editar-cliente'
import { RegistroRapido } from './registro-rapido'

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{rotulo}</span>
      <span className="text-sm">{children}</span>
    </div>
  )
}

export function FichaCliente({ id }: { id: string }) {
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const nomeDe = useNomeDoUsuario()
  const [registro, setRegistro] = useState(false)
  const [editar, setEditar] = useState(false)
  const [novaTarefa, setNovaTarefa] = useState(false)
  const [novoAtendimento, setNovoAtendimento] = useState(false)

  const cliente = useQuery({
    queryKey: [...chaves.clientes, 'ficha', id],
    queryFn: () => api<Cliente>(`/contatos/${id}`),
  })
  const atendimentos = useQuery({
    queryKey: [...chaves.atendimentos, 'do-cliente', id],
    queryFn: () => api<Pagina<Atendimento>>('/negocios', { query: { contatoId: id, limit: 50 } }),
  })
  const tarefas = useQuery({
    queryKey: [...chaves.tarefas, 'do-cliente', id],
    queryFn: () =>
      api<Pagina<Tarefa>>('/atividades', {
        query: { contatoId: id, concluida: false, limit: 50 },
      }),
  })

  if (cliente.isPending) return <Carregando linhas={6} />
  if (cliente.isError || !cliente.data) {
    const naoExiste = cliente.error instanceof ErroApi && cliente.error.status === 404
    return (
      <Painel>
        <Vazio>
          {naoExiste ? 'Cliente não encontrado.' : 'Não foi possível carregar o cliente.'}
        </Vazio>
        <Link href="/clientes" className="text-center text-sm text-primary">
          Voltar para Clientes
        </Link>
      </Painel>
    )
  }

  const c = cliente.data
  const wa = linkWhatsapp(c.telefonePrincipal)
  const autor = nomeDe(c.criadoPor)

  return (
    <>
      <header className="glass flex flex-col gap-3 rounded-[24px] px-5 py-4">
        <Link
          href="/clientes"
          className="flex items-center gap-1 self-start text-[13px] font-medium text-primary hover:text-primary-hover"
        >
          <ChevronLeft className="size-4" />
          Clientes
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar nome={c.nome} className="size-11 text-sm" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.02em]">
              {c.nome}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
              {c.servicos.map((s) => (
                <SeloBeneficio key={s.id} nome={s.nome} cor={s.cor} />
              ))}
              <button
                type="button"
                onClick={() => setNovoAtendimento(true)}
                className="rounded-md border border-dashed border-border px-2 py-0.5 text-xs font-medium text-muted-foreground hover:bg-accent"
              >
                + benefício
              </button>
              <span>
                · Origem: {textoOrigem(c)} · Responsável:{' '}
                {primeiroNome(nomeDe(c.responsavelId) ?? '—')}
              </span>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {wa && (
              <Button asChild>
                <a href={wa} target="_blank" rel="noreferrer">
                  <MessageCircle />
                  Chamar no WhatsApp
                </a>
              </Button>
            )}
            <Button variant="outline" onClick={() => setRegistro(true)}>
              Registrar conversa
            </Button>
            <Button variant="outline" onClick={() => setEditar(true)}>
              Editar
            </Button>
          </div>
        </div>
      </header>

      {registro && <RegistroRapido contatoId={c.id} aoFechar={() => setRegistro(false)} />}
      {novaTarefa && (
        <NovaTarefa cliente={{ id: c.id, nome: c.nome }} aoFechar={() => setNovaTarefa(false)} />
      )}

      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
          <Painel id="dados" titulo="Dados">
            <div className="flex flex-col gap-3 px-1">
              <Dado rotulo="Telefones">
                {c.telefones.length === 0 && <span className="text-muted-foreground">nenhum</span>}
                {c.telefones.map((t) => (
                  <span key={t.id} className="flex items-center gap-2">
                    {t.formatado}
                    {t.principal && (
                      <Selo className="bg-accent text-accent-foreground">principal</Selo>
                    )}
                  </span>
                ))}
              </Dado>
              <Dado rotulo="E-mail">
                {c.email ?? <span className="text-muted-foreground">não informado</span>}
              </Dado>
              <Dado rotulo="Criado em">
                {diaMes(c.criadoEm, fuso)}
                {autor ? ` · por ${primeiroNome(autor)}` : ''}
              </Dado>
              {c.observacoes && (
                <Dado rotulo="Observações">
                  <span className="whitespace-pre-line">{c.observacoes}</span>
                </Dado>
              )}
            </div>
          </Painel>

          <Painel
            id="tarefas"
            titulo="Tarefas"
            acoes={
              <Button variant="ghost" size="sm" onClick={() => setNovaTarefa(true)}>
                + Nova
              </Button>
            }
          >
            {tarefas.isPending ? (
              <Carregando linhas={2} />
            ) : !tarefas.data?.data.length ? (
              <Vazio>Nenhuma tarefa pendente.</Vazio>
            ) : (
              tarefas.data.data.map((t) => (
                <LinhaTarefa key={t.id} tarefa={{ ...t, contato: null }} fuso={fuso} compacta />
              ))
            )}
          </Painel>
        </div>

        <div className="flex min-w-0 flex-[2_1_480px] flex-col gap-3.5">
          <PainelTriagemCliente contatoId={c.id} fuso={fuso} />

          <Painel
            id="atendimentos"
            titulo="Atendimentos"
            acoes={
              <Button variant="ghost" size="sm" onClick={() => setNovoAtendimento(true)}>
                + Novo atendimento
              </Button>
            }
          >
            {atendimentos.isPending ? (
              <Carregando linhas={1} />
            ) : !atendimentos.data?.data.length ? (
              <Vazio>Nenhum atendimento.</Vazio>
            ) : (
              atendimentos.data.data.map((a) => (
                <Link
                  key={a.id}
                  href={`/atendimentos/${a.id}`}
                  className={cn(linha, 'flex-wrap text-sm text-foreground hover:bg-secondary')}
                >
                  {a.servico ? (
                    <SeloBeneficio nome={a.servico.nome} cor={a.servico.cor} />
                  ) : (
                    <Selo>Sem benefício</Selo>
                  )}
                  <span className="text-foreground/80">{a.etapa?.nome ?? '—'}</span>
                  {a.status !== 'aberto' && (
                    <Selo
                      className={
                        a.status === 'ganho'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-red-50 text-red-800'
                      }
                    >
                      {STATUS_ATENDIMENTO[a.status]}
                    </Selo>
                  )}
                  <span className="ml-auto font-medium">{moeda(a.valor)}</span>
                  <span className="text-xs text-muted-foreground">
                    {a.dataFechamentoPrevista
                      ? `previsto ${a.dataFechamentoPrevista.slice(8, 10)}/${a.dataFechamentoPrevista.slice(5, 7)}`
                      : `aberto ${quando(a.criadoEm, fuso)}`}
                  </span>
                </Link>
              ))
            )}
          </Painel>

          <Historico filtro={{ contatoId: c.id }} fuso={fuso} />
        </div>
      </div>

      <EditarCliente cliente={c} aberto={editar} aoFechar={() => setEditar(false)} />
      <NovoAtendimento
        cliente={{ id: c.id, nome: c.nome }}
        aberto={novoAtendimento}
        aoFechar={() => setNovoAtendimento(false)}
      />
    </>
  )
}
