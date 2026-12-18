'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo, Selecao, Texto } from '../../_componentes/campos'
import { Carregando, Selo, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { useEu } from '../../_lib/consultas'
import { TituloSecao } from './titulo-secao'

// Google Agenda (E12, 16/12): cada pessoa conecta a própria agenda; o admin escolhe a que a
// Deyzi usa e os horários que ela oferece. Reuniões online e gratuitas, com Google Meet.

interface Faixa {
  inicio: string
  fim: string
}

interface Horarios {
  dias: number[]
  faixas: Faixa[]
  duracaoMin: number
  antecedenciaMin: number
  diasUteis: number
  quantos: number
}

interface Agenda {
  id: string
  usuarioId: string
  nome: string
  email: string | null
  daDeyzi: boolean
  horarios: Horarios
  minha: boolean
}

interface Resposta {
  configurado: boolean
  padrao: Horarios
  data: Agenda[]
}

const DIAS = [
  { n: 1, nome: 'Seg' },
  { n: 2, nome: 'Ter' },
  { n: 3, nome: 'Qua' },
  { n: 4, nome: 'Qui' },
  { n: 5, nome: 'Sex' },
  { n: 6, nome: 'Sáb' },
  { n: 7, nome: 'Dom' },
]

const AVISOS: Record<string, { tipo: 'ok' | 'erro'; texto: string }> = {
  conectada: { tipo: 'ok', texto: 'Agenda do Google conectada.' },
  cancelado: { tipo: 'erro', texto: 'Conexão cancelada no Google.' },
  expirado: { tipo: 'erro', texto: 'O login no Google demorou demais. Tente de novo.' },
  'sem-configuracao': {
    tipo: 'erro',
    texto: 'O Google ainda não foi configurado no servidor (README, passo 14).',
  },
  'sem-chave': {
    tipo: 'erro',
    texto: 'Falta a chave de cifra no servidor (DADOS_SENSIVEIS_CHAVE).',
  },
  'sem-permissao-continua': {
    tipo: 'erro',
    texto:
      'O Google não liberou o acesso contínuo. Remova o acesso do CRM em myaccount.google.com > Segurança e conecte de novo.',
  },
  erro: { tipo: 'erro', texto: 'Não deu para conectar a agenda. Tente de novo.' },
}

const chaveAgenda = ['agenda'] as const

export function SecaoAgenda() {
  const busca = useSearchParams()
  const eu = useEu()
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const qc = useQueryClient()
  const lista = useQuery({ queryKey: chaveAgenda, queryFn: () => api<Resposta>('/agenda') })

  // Resultado do login do Google (?agenda=...), uma vez.
  const resultado = busca.get('agenda')
  useEffect(() => {
    const aviso = resultado ? AVISOS[resultado] : undefined
    if (!aviso) return
    if (aviso.tipo === 'ok') toast.success(aviso.texto)
    else toast.error(aviso.texto)
    window.history.replaceState(null, '', '/configuracoes?secao=agenda')
  }, [resultado])

  const atualizar = useMutation({
    mutationFn: (v: { id: string; daDeyzi?: true; horarios?: Horarios | null }) =>
      api(`/agenda/${v.id}`, {
        method: 'PATCH',
        body: { daDeyzi: v.daDeyzi, horarios: v.horarios },
      }),
    onSuccess: () => {
      toast.success('Agenda atualizada.')
      qc.invalidateQueries({ queryKey: chaveAgenda })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const desconectar = useMutation({
    mutationFn: (id: string) => api(`/agenda/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Agenda desconectada.')
      qc.invalidateQueries({ queryKey: chaveAgenda })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const minha = lista.data?.data.find((a) => a.minha)

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Agenda"
        sub="A Deyzi oferece horários livres da agenda escolhida e marca a reunião online (Google Meet) quando a pessoa escolhe."
      >
        {lista.data?.configurado && !minha && (
          // Navegação de verdade (não fetch): a rota redireciona para o login do Google.
          <Button
            size="sm"
            onClick={() => window.location.assign('/api/v1/agenda/google/conectar')}
          >
            Conectar minha agenda do Google
          </Button>
        )}
      </TituloSecao>

      {lista.isPending ? (
        <Carregando linhas={2} />
      ) : lista.isError ? (
        <Vazio>{mensagemDeErro(lista.error)}</Vazio>
      ) : !lista.data.configurado ? (
        <Vazio>
          O Google Agenda ainda não foi configurado no servidor. Siga o passo 14 do README do
          servidor (infra/local) e depois volte aqui.
        </Vazio>
      ) : !lista.data.data.length ? (
        <Vazio>
          Nenhuma agenda conectada. Quem atende as reuniões entra aqui e clica em &ldquo;Conectar
          minha agenda do Google&rdquo;.
        </Vazio>
      ) : (
        <div className="flex flex-col gap-3">
          {lista.data.data.map((a) => (
            <CartaoAgenda
              // Recria o cartão quando os horários salvos mudam (o rascunho volta ao salvo).
              key={`${a.id}-${JSON.stringify(a.horarios)}`}
              agenda={a}
              podeEscolher={admin}
              podeEditar={admin || a.minha}
              salvando={atualizar.isPending}
              aoUsarNaDeyzi={() => atualizar.mutate({ id: a.id, daDeyzi: true })}
              aoSalvarHorarios={(horarios) => atualizar.mutate({ id: a.id, horarios })}
              aoDesconectar={() => desconectar.mutate(a.id)}
              desconectando={desconectar.isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function CartaoAgenda({
  agenda: a,
  podeEscolher,
  podeEditar,
  salvando,
  aoUsarNaDeyzi,
  aoSalvarHorarios,
  aoDesconectar,
  desconectando,
}: {
  agenda: Agenda
  podeEscolher: boolean
  podeEditar: boolean
  salvando: boolean
  aoUsarNaDeyzi: () => void
  aoSalvarHorarios: (h: Horarios) => void
  aoDesconectar: () => void
  desconectando: boolean
}) {
  const [h, setH] = useState<Horarios>(a.horarios)
  const mudou = JSON.stringify(h) !== JSON.stringify(a.horarios)

  const numero =
    (campo: keyof Horarios) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setH({ ...h, [campo]: Number(e.target.value) })

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{a.nome}</div>
          <div className="text-[13px] text-muted-foreground">{a.email ?? 'conta do Google'}</div>
        </div>
        {a.daDeyzi && <Selo className="bg-accent text-accent-foreground">Agenda da Deyzi</Selo>}
        <div className="ml-auto flex gap-2">
          {podeEscolher && !a.daDeyzi && (
            <Button size="sm" variant="outline" disabled={salvando} onClick={aoUsarNaDeyzi}>
              Usar na Deyzi
            </Button>
          )}
          {a.minha && (
            <Button size="sm" variant="ghost" disabled={desconectando} onClick={aoDesconectar}>
              Desconectar
            </Button>
          )}
        </div>
      </div>

      {a.daDeyzi && (
        <fieldset disabled={!podeEditar} className="flex flex-col gap-3">
          <legend className="mb-1 text-[13px] font-semibold text-foreground/80">
            Horários que a Deyzi oferece
          </legend>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">
            {DIAS.map((d) => {
              const ativo = h.dias.includes(d.n)
              return (
                <button
                  key={d.n}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() =>
                    setH({
                      ...h,
                      dias: ativo
                        ? h.dias.filter((x) => x !== d.n)
                        : [...h.dias, d.n].sort((x, y) => x - y),
                    })
                  }
                  className={
                    ativo
                      ? 'h-8 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-foreground'
                      : 'h-8 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-slate-900/[0.04]'
                  }
                >
                  {d.nome}
                </button>
              )
            })}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {h.faixas.map((f, i) => (
              <Campo key={i} rotulo={i === 0 ? 'Manhã' : 'Tarde'} htmlFor={`faixa-${a.id}-${i}`}>
                <div className="flex items-center gap-2">
                  <Texto
                    id={`faixa-${a.id}-${i}`}
                    type="time"
                    value={f.inicio}
                    onChange={(e) =>
                      setH({
                        ...h,
                        faixas: h.faixas.map((x, j) =>
                          j === i ? { ...x, inicio: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <span className="text-[13px] text-muted-foreground">até</span>
                  <Texto
                    type="time"
                    aria-label="Fim"
                    value={f.fim}
                    onChange={(e) =>
                      setH({
                        ...h,
                        faixas: h.faixas.map((x, j) =>
                          j === i ? { ...x, fim: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </div>
              </Campo>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Duração da reunião" htmlFor={`dur-${a.id}`}>
              <Selecao id={`dur-${a.id}`} value={h.duracaoMin} onChange={numero('duracaoMin')}>
                {[20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m} minutos
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Antecedência mínima" htmlFor={`ant-${a.id}`}>
              <Selecao
                id={`ant-${a.id}`}
                value={h.antecedenciaMin}
                onChange={numero('antecedenciaMin')}
              >
                {[60, 120, 240, 1440].map((m) => (
                  <option key={m} value={m}>
                    {m < 1440 ? `${m / 60} hora${m > 60 ? 's' : ''}` : '1 dia'}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Olhar quantos dias à frente" htmlFor={`dias-${a.id}`}>
              <Selecao id={`dias-${a.id}`} value={h.diasUteis} onChange={numero('diasUteis')}>
                {[3, 5, 10].map((d) => (
                  <option key={d} value={d}>
                    {d} dias de atendimento
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>
          {podeEditar && (
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={!mudou || salvando || !h.dias.length}
                onClick={() => aoSalvarHorarios(h)}
              >
                Salvar horários
              </Button>
              {mudou && (
                <Button size="sm" variant="ghost" onClick={() => setH(a.horarios)}>
                  Desfazer
                </Button>
              )}
            </div>
          )}
        </fieldset>
      )}
    </div>
  )
}
