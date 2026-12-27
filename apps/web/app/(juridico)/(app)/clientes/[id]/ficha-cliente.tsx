'use client'

import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, MessageCircle, Video } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Historico } from '../../../_componentes/historico'
import { LinhaTarefa } from '../../../_componentes/linha-tarefa'
import { NovaTarefa } from '../../../_componentes/nova-tarefa'
import { NovoAtendimento } from '../../../_componentes/novo-atendimento'
import { ProcessosDoCliente } from '../../../_componentes/processos-do-cliente'
import { DocumentosDoCliente } from '../../../_componentes/assinatura/documentos-do-cliente'
import { Carregando, linha, Painel, Selo, SeloBeneficio, Vazio } from '../../../_componentes/ui'
import { api, ErroApi, type Pagina } from '../../../_lib/api'
import { PainelTriagemCliente } from '../../../_componentes/triagem'
import { chaves, useEu, useFunis, useNomeDoUsuario } from '../../../_lib/consultas'
import {
  diaMes,
  diaRelativo,
  hora,
  iniciais,
  linkWhatsapp,
  moeda,
  primeiroNome,
  quando,
} from '../../../_lib/formato'
import { STATUS_ATENDIMENTO, textoOrigem } from '../../../_lib/rotulos'
import type { Atendimento, Cliente, Tarefa } from '../../../_lib/tipos'
import { EditarCliente } from './editar-cliente'
import { RegistroRapido } from './registro-rapido'

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{rotulo}</span>
      <span className="text-sm font-medium">{children}</span>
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
  const funis = useFunis()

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
  // Jornada: etapas abertas do funil do atendimento em andamento (ou do mais recente).
  const lista = atendimentos.data?.data ?? []
  const atual = lista.find((a) => a.status === 'aberto') ?? lista[0]
  const etapas = (funis.data?.find((f) => f.id === atual?.pipelineId)?.etapas ?? []).filter(
    (e) => e.tipo !== 'perdida',
  )
  const posicao = etapas.findIndex((e) => e.id === atual?.etapa?.id)
  const reuniao = (tarefas.data?.data ?? [])
    .filter((t) => t.tipo === 'reuniao' && t.dataVencimento)
    .sort((x, y) => x.dataVencimento!.localeCompare(y.dataVencimento!))[0]
  const linkMeet = reuniao?.descricao?.match(/https:\/\/meet\.google\.com\/[\w-]+/)?.[0]
  const outras = (tarefas.data?.data ?? []).filter((t) => t.id !== reuniao?.id)

  return (
    <>
      <Link
        href="/clientes"
        className="flex items-center gap-1.5 self-start px-1 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        Clientes
      </Link>

      {registro && <RegistroRapido contatoId={c.id} aoFechar={() => setRegistro(false)} />}
      {novaTarefa && (
        <NovaTarefa cliente={{ id: c.id, nome: c.nome }} aoFechar={() => setNovaTarefa(false)} />
      )}

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <section
          aria-label="Cliente"
          className="glass flex flex-col gap-[18px] rounded-[24px] px-6 py-5 lg:col-span-3"
        >
          <div className="flex flex-col items-center gap-2.5 pt-1.5 text-center">
            <span className="flex size-20 items-center justify-center rounded-full bg-foreground font-display text-[28px] font-medium text-background shadow-[0_0_0_4px_var(--card),0_0_0_6px_var(--accent-2)]">
              {iniciais(c.nome)}
            </span>
            <span>
              <h1 className="font-display text-2xl font-medium">{c.nome}</h1>
              <span className="text-[13px] text-muted-foreground">
                Cliente desde {diaMes(c.criadoEm, fuso)}
              </span>
            </span>
            <span className="flex flex-wrap justify-center gap-1.5">
              {c.servicos.map((s) => (
                <SeloBeneficio key={s.id} nome={s.nome} cor={s.cor} />
              ))}
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-foreground/75">
                {textoOrigem(c)}
              </span>
            </span>
          </div>
          <div className="flex gap-2">
            {wa ? (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground text-[13px] font-medium text-background"
              >
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            ) : (
              <Button variant="secondary" className="flex-1" onClick={() => setRegistro(true)}>
                Registrar conversa
              </Button>
            )}
            <Button variant="outline" className="flex-1" onClick={() => setEditar(true)}>
              Editar
            </Button>
          </div>
          <div className="flex flex-col gap-3.5 border-t pt-4">
            <Dado rotulo="Telefones">
              {c.telefones.length === 0 && (
                <span className="font-normal text-muted-foreground">nenhum</span>
              )}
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
              {c.email ?? <span className="font-normal text-muted-foreground">não informado</span>}
            </Dado>
            <Dado rotulo="Responsável">{nomeDe(c.responsavelId) ?? '—'}</Dado>
            <Dado rotulo="Criado em">
              {diaMes(c.criadoEm, fuso)}
              {autor ? ` · por ${primeiroNome(autor)}` : ''}
            </Dado>
            {c.observacoes && (
              <Dado rotulo="Observações">
                <span className="font-normal whitespace-pre-line">{c.observacoes}</span>
              </Dado>
            )}
          </div>
          {wa && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setRegistro(true)}
            >
              Registrar conversa
            </Button>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
          {etapas.length > 0 && (
            <section
              aria-labelledby="t-jornada"
              className="glass flex flex-col gap-4 rounded-[24px] px-6 py-5"
            >
              <div className="flex items-center">
                <h2 id="t-jornada" className="text-[15px] font-semibold">
                  Jornada
                </h2>
                {atual && (
                  <Link
                    href={`/atendimentos/${atual.id}`}
                    className="ml-auto text-xs text-muted-foreground hover:text-foreground"
                  >
                    {atual.servico?.nome ?? 'Atendimento'} · {moeda(atual.valor)}
                  </Link>
                )}
              </div>
              <ol className="flex gap-2">
                {etapas.map((e, i) => (
                  <li
                    key={e.id}
                    aria-current={i === posicao ? 'step' : undefined}
                    className="flex min-w-0 flex-1 flex-col gap-2"
                  >
                    <span
                      className={cn(
                        'h-1.5 rounded-full',
                        i < posicao
                          ? 'bg-primary'
                          : i === posicao
                            ? 'bg-foreground'
                            : 'bg-[#e9e8ee] dark:bg-secondary',
                      )}
                    />
                    <span
                      className={cn(
                        'truncate text-xs',
                        i === posicao
                          ? 'font-semibold'
                          : i < posicao
                            ? 'text-foreground/75'
                            : 'text-muted-foreground',
                      )}
                    >
                      {e.nome}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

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
            ) : !lista.length ? (
              <Vazio>Nenhum atendimento.</Vazio>
            ) : (
              lista.map((a) => (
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

        <aside className="flex flex-col gap-5 lg:col-span-3">
          {reuniao?.dataVencimento && (
            <section className="flex flex-col gap-3 rounded-[24px] bg-foreground p-5 text-background shadow-[0_20px_40px_-24px_rgb(18_18_22/0.7)]">
              <span className="text-xs text-background/65">Próxima reunião</span>
              <span className="font-display text-[26px] leading-tight font-medium first-letter:uppercase">
                {diaRelativo(reuniao.dataVencimento, fuso)}, {hora(reuniao.dataVencimento, fuso)}
              </span>
              <span className="text-[13px] text-background/75">{reuniao.titulo}</span>
              {linkMeet && (
                <a
                  href={linkMeet}
                  target="_blank"
                  rel="noreferrer"
                  className="gradiente-marca flex items-center justify-center gap-1.5 rounded-full py-2.5 text-[13px] font-semibold"
                >
                  <Video className="size-4" /> Entrar no Meet
                </a>
              )}
            </section>
          )}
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
            ) : !outras.length ? (
              <Vazio>Nenhuma tarefa pendente.</Vazio>
            ) : (
              outras.map((t) => (
                <LinhaTarefa key={t.id} tarefa={{ ...t, contato: null }} fuso={fuso} compacta />
              ))
            )}
          </Painel>
          <ProcessosDoCliente contatoId={c.id} fuso={fuso} />
          <DocumentosDoCliente
            cliente={{ id: c.id, nome: c.nome }}
            atendimentos={lista.map((a) => ({ id: a.id, beneficio: a.servico?.nome ?? null }))}
          />
        </aside>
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
