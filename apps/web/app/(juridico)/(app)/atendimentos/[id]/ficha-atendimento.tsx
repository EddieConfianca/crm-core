'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AreaTexto, Campo, Selecao, Texto } from '../../../_componentes/campos'
import { lerValor } from '../../../_componentes/escolha-funil'
import { Historico } from '../../../_componentes/historico'
import { LinhaTarefa } from '../../../_componentes/linha-tarefa'
import { NovaTarefa } from '../../../_componentes/nova-tarefa'
import { Avatar, Carregando, linha, Painel, SeloBeneficio, Vazio } from '../../../_componentes/ui'
import { api, ErroApi, mensagemDeErro, type Pagina } from '../../../_lib/api'
import {
  chaves,
  useBeneficios,
  useEu,
  useFunis,
  useNomeDoUsuario,
  useResponsaveis,
} from '../../../_lib/consultas'
import { linkWhatsapp, primeiroNome, quando } from '../../../_lib/formato'
import { MOTIVOS_PERDA, motivoLegivel } from '../../../_lib/rotulos'
import type { Atendimento, Cliente, Tarefa } from '../../../_lib/tipos'

const formatoValor = (v: number | null) =>
  v === null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })

export function FichaAtendimento({ id }: { id: string }) {
  const qc = useQueryClient()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const funis = useFunis()
  const beneficios = useBeneficios()
  const responsaveis = useResponsaveis()
  const nomeDe = useNomeDoUsuario()
  const [perda, setPerda] = useState(false)
  const [motivo, setMotivo] = useState<string>(MOTIVOS_PERDA[0])
  const [detalhe, setDetalhe] = useState('')
  const [novaTarefa, setNovaTarefa] = useState(false)

  const chave = [...chaves.atendimentos, 'ficha', id]
  const atend = useQuery({ queryKey: chave, queryFn: () => api<Atendimento>(`/negocios/${id}`) })
  const a = atend.data
  const cliente = useQuery({
    queryKey: [...chaves.clientes, 'ficha', a?.contato?.id],
    queryFn: () => api<Cliente>(`/contatos/${a!.contato!.id}`),
    enabled: !!a?.contato,
  })
  const tarefas = useQuery({
    queryKey: [...chaves.tarefas, 'do-atendimento', id],
    queryFn: () =>
      api<Pagina<Tarefa>>('/atividades', {
        query: { negocioId: id, limit: 50, orderBy: 'criadoEm', order: 'desc' },
      }),
  })

  const depois = (n: Atendimento) => {
    qc.setQueryData(chave, n)
    qc.invalidateQueries({ queryKey: chaves.atendimentos })
    qc.invalidateQueries({ queryKey: chaves.clientes })
  }
  const acao = useMutation({
    mutationFn: (p: { caminho: string; body?: unknown; method?: string }) =>
      api<Atendimento>(`/negocios/${id}${p.caminho}`, {
        method: p.method ?? 'POST',
        body: p.body ?? {},
      }),
    onSuccess: depois,
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  if (atend.isPending) return <Carregando linhas={6} />
  if (atend.isError || !a) {
    const naoExiste = atend.error instanceof ErroApi && atend.error.status === 404
    return (
      <Painel>
        <Vazio>
          {naoExiste ? 'Atendimento não encontrado.' : 'Não foi possível carregar o atendimento.'}
        </Vazio>
      </Painel>
    )
  }

  const funil = funis.data?.find((f) => f.id === a.pipelineId)
  const etapas = funil?.etapas ?? []
  const atual = etapas.findIndex((e) => e.id === a.etapa?.id)
  const status =
    a.status === 'ganho'
      ? { texto: 'Ganho', classe: 'bg-emerald-50 text-emerald-800' }
      : a.status === 'perdido'
        ? {
            texto: `Perdido${a.motivoPerda ? ` · ${motivoLegivel(a.motivoPerda)}` : ''}`,
            classe: 'bg-red-50 text-red-800',
          }
        : { texto: `Em aberto · ${a.etapa?.nome ?? ''}`, classe: 'bg-secondary text-foreground/80' }

  function salvar(campo: string, valor: unknown) {
    acao.mutate(
      { caminho: '', method: 'PATCH', body: { [campo]: valor } },
      { onSuccess: () => toast.success('Salvo.', { duration: 1200 }) },
    )
  }

  const c = cliente.data
  const wa = linkWhatsapp(c?.telefonePrincipal)
  const criador = nomeDe(a.criadoPor)

  return (
    <>
      <header className="glass flex flex-col gap-3 rounded-[24px] px-5 py-4">
        <Link
          href={`/atendimentos?funil=${a.pipelineId}`}
          className="flex items-center gap-1 self-start text-[13px] font-medium text-primary hover:text-primary-hover"
        >
          <ChevronLeft className="size-4" />
          Jornada{funil ? ` · ${funil.nome}` : ''}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.02em]">
              {a.contato ? (
                <Link href={`/clientes/${a.contato.id}`} className="hover:text-primary">
                  {a.contato.nome}
                </Link>
              ) : (
                'Atendimento'
              )}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              {a.servico && <SeloBeneficio nome={a.servico.nome} cor={a.servico.cor} />}
              <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', status.classe)}>
                {status.texto}
              </span>
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            {a.status !== 'ganho' && (
              <Button
                disabled={acao.isPending}
                onClick={() =>
                  acao.mutate(
                    { caminho: '/ganhar' },
                    { onSuccess: () => toast.success('Atendimento ganho.') },
                  )
                }
              >
                <Check />
                Marcar ganho
              </Button>
            )}
            {a.status !== 'perdido' && (
              <Button variant="outline" onClick={() => setPerda(true)}>
                Marcar perdido
              </Button>
            )}
          </div>
        </div>

        <ol
          aria-label="Etapas do funil"
          className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-1.5"
        >
          {etapas.map((e, i) => {
            const eAtual = i === atual
            const feito = a.status !== 'perdido' && atual >= 0 && i < atual && e.tipo === 'aberta'
            return (
              <li key={e.id}>
                <button
                  type="button"
                  aria-current={eAtual ? 'step' : undefined}
                  disabled={eAtual || acao.isPending}
                  onClick={() => acao.mutate({ caminho: '/mover', body: { etapaId: e.id } })}
                  title={e.nome}
                  className={cn(
                    'h-9 w-full truncate rounded-lg border px-2.5 text-[13px] font-medium',
                    eAtual
                      ? 'border-primary bg-primary text-primary-foreground'
                      : feito
                        ? 'border-accent bg-accent text-accent-foreground hover:border-primary'
                        : 'border-border bg-card text-muted-foreground hover:border-primary',
                  )}
                >
                  {e.nome}
                </button>
              </li>
            )
          })}
        </ol>

        {perda && (
          <form
            className={cn(linha, 'flex-wrap items-end')}
            onSubmit={(ev) => {
              ev.preventDefault()
              const texto = detalhe.trim() ? `${motivo}: ${detalhe.trim()}` : motivo
              acao.mutate(
                { caminho: '/perder', body: { motivo: texto } },
                {
                  onSuccess: () => {
                    setPerda(false)
                    setDetalhe('')
                    toast.success('Atendimento marcado como perdido.')
                  },
                },
              )
            }}
          >
            <Campo
              rotulo="Motivo da perda"
              htmlFor="p-motivo"
              obrigatorio
              className="min-w-[220px] flex-1"
            >
              <Selecao id="p-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                {MOTIVOS_PERDA.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Detalhe" htmlFor="p-detalhe" className="min-w-[220px] flex-1">
              <Texto
                id="p-detalhe"
                placeholder="Opcional"
                value={detalhe}
                onChange={(e) => setDetalhe(e.target.value)}
              />
            </Campo>
            <Button type="button" variant="outline" onClick={() => setPerda(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={acao.isPending}>
              Confirmar perda
            </Button>
          </form>
        )}
      </header>

      {novaTarefa && (
        <NovaTarefa cliente={a.contato} negocioId={a.id} aoFechar={() => setNovaTarefa(false)} />
      )}

      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
          <Painel id="detalhes" titulo="Detalhes">
            {/* Chave pela atualização: o formulário recarrega quando o atendimento muda. */}
            <div key={a.atualizadoEm} className="flex flex-col gap-3 px-1">
              <Campo rotulo="Valor estimado" htmlFor="d-valor">
                <Texto
                  id="d-valor"
                  inputMode="decimal"
                  defaultValue={formatoValor(a.valor)}
                  placeholder="R$ 0,00"
                  onBlur={(e) => {
                    const v = lerValor(e.target.value)
                    if (v === undefined) return toast.error('Valor inválido.')
                    if (v !== a.valor) salvar('valor', v)
                  }}
                />
              </Campo>
              <Campo rotulo="Data prevista" htmlFor="d-data">
                <Texto
                  id="d-data"
                  type="date"
                  defaultValue={a.dataFechamentoPrevista ?? ''}
                  onBlur={(e) => {
                    const v = e.target.value || null
                    if (v !== a.dataFechamentoPrevista) salvar('dataFechamentoPrevista', v)
                  }}
                />
              </Campo>
              <Campo rotulo="Responsável" htmlFor="d-resp">
                <Selecao
                  id="d-resp"
                  value={a.responsavelId ?? ''}
                  onChange={(e) => salvar('responsavelId', e.target.value || null)}
                >
                  <option value="">Ninguém</option>
                  {responsaveis.data?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </Selecao>
              </Campo>
              <Campo rotulo="Benefício" htmlFor="d-ben">
                <Selecao
                  id="d-ben"
                  value={a.servico?.id ?? ''}
                  onChange={(e) => salvar('servicoId', e.target.value || null)}
                >
                  <option value="">Sem benefício</option>
                  {beneficios.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                    </option>
                  ))}
                </Selecao>
              </Campo>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Criado</span>
                <span className="text-sm">
                  {quando(a.criadoEm, fuso)}
                  {criador ? ` · por ${primeiroNome(criador)}` : ''}
                </span>
              </div>
              <Campo rotulo="Observações" htmlFor="d-obs">
                <AreaTexto
                  id="d-obs"
                  rows={3}
                  defaultValue={a.observacoes ?? ''}
                  onBlur={(e) => {
                    const v = e.target.value.trim() || null
                    if (v !== (a.observacoes ?? null)) salvar('observacoes', v)
                  }}
                />
              </Campo>
              <span className="text-xs text-muted-foreground">
                Alterações salvam sozinhas ao sair do campo.
              </span>
            </div>
          </Painel>

          <Painel id="cliente" titulo="Cliente">
            {a.contato ? (
              <>
                <Link
                  href={`/clientes/${a.contato.id}`}
                  className={cn(linha, 'text-foreground hover:bg-secondary')}
                >
                  <Avatar nome={a.contato.nome} />
                  <span className="flex min-w-0 flex-col">
                    <strong className="text-sm font-semibold">{a.contato.nome}</strong>
                    <span className="text-[13px] text-muted-foreground">
                      {c?.telefonePrincipal?.formatado ?? ''}
                    </span>
                  </span>
                </Link>
                {wa && (
                  <Button variant="outline" asChild>
                    <a href={wa} target="_blank" rel="noreferrer">
                      Chamar no WhatsApp
                    </a>
                  </Button>
                )}
              </>
            ) : (
              <Vazio>Sem cliente.</Vazio>
            )}
          </Painel>
        </div>

        <div className="flex min-w-0 flex-[2_1_480px] flex-col gap-3.5">
          <Painel
            id="tarefas"
            titulo="Tarefas do atendimento"
            acoes={
              <Button variant="ghost" size="sm" onClick={() => setNovaTarefa(true)}>
                + Nova tarefa
              </Button>
            }
          >
            {tarefas.isPending ? (
              <Carregando linhas={2} />
            ) : !tarefas.data?.data.length ? (
              <Vazio>Nenhuma tarefa.</Vazio>
            ) : (
              tarefas.data.data.map((t) => (
                <LinhaTarefa
                  key={t.id}
                  tarefa={{ ...t, contato: null, negocio: null }}
                  fuso={fuso}
                />
              ))
            )}
          </Painel>
          <Historico
            filtro={{ negocioId: a.id }}
            gravarCom={{ negocioId: a.id, contatoId: a.contato?.id }}
            fuso={fuso}
          />
        </div>
      </div>
    </>
  )
}
