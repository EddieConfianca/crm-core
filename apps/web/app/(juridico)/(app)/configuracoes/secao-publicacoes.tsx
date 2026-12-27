'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo, Texto } from '../../_componentes/campos'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useConta, useEu } from '../../_lib/consultas'
import { quando } from '../../_lib/formato'
import type { AdvogadoMonitorado } from '../../_lib/tipos'
import { TituloSecao } from './titulo-secao'

// Publicações (E13): advogados cujas intimações o sistema busca no DJEN, 2 a 4 vezes por dia
// (a cada 6 h) ou na hora com "Buscar agora". Grátis: consulta pública do CNJ.

const CHAVE = [...chaves.publicacoes, 'advogados']

export function SecaoPublicacoes() {
  const qc = useQueryClient()
  const eu = useEu()
  const fuso = useConta().data?.fusoHorario
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const lista = useQuery({
    queryKey: CHAVE,
    queryFn: () => api<{ data: AdvogadoMonitorado[] }>('/processos/advogados'),
  })
  const [nome, setNome] = useState('')
  const [oab, setOab] = useState('')
  const [uf, setUf] = useState('AM')

  const criar = useMutation({
    mutationFn: () => api('/processos/advogados', { body: { nome, oab, uf } }),
    onSuccess: () => {
      toast.success(
        'Advogado cadastrado. A primeira busca traz os últimos 30 dias em até 1 minuto.',
      )
      setNome('')
      setOab('')
      qc.invalidateQueries({ queryKey: chaves.publicacoes })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })
  const mudar = useMutation({
    mutationFn: (p: { id: string; body: Record<string, unknown> }) =>
      api(`/processos/advogados/${p.id}`, { method: 'PATCH', body: p.body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.publicacoes }),
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Publicações"
        sub="O sistema busca no DJEN (Diário de Justiça Eletrônico Nacional) as publicações em nome destes advogados, a cada 6 horas. Cada busca com novidade cria uma tarefa para ler. Consulta pública e gratuita do CNJ."
      />
      {lista.isPending ? (
        <Carregando linhas={2} />
      ) : lista.isError ? (
        <Vazio>{mensagemDeErro(lista.error)}</Vazio>
      ) : lista.data.data.length === 0 ? (
        <Vazio>Nenhum advogado acompanhado ainda.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {lista.data.data.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4"
            >
              <div className="min-w-[200px] flex-1">
                <span className="font-semibold">{a.nome}</span>
                <span className="ml-2 text-[13px] text-muted-foreground">
                  OAB/{a.uf} {a.oab}
                </span>
                <p className="text-[12px] text-muted-foreground">
                  {!a.ativo
                    ? 'Pausado'
                    : a.sincronizarAgora
                      ? 'Buscando agora…'
                      : a.ultimoErro
                        ? `Última busca falhou: ${a.ultimoErro}`
                        : a.ultimaSincronizacaoEm
                          ? `Última busca ${quando(a.ultimaSincronizacaoEm, fuso)}`
                          : 'Primeira busca em instantes'}
                </p>
              </div>
              {admin && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!a.ativo || a.sincronizarAgora || mudar.isPending}
                    onClick={() => mudar.mutate({ id: a.id, body: { sincronizarAgora: true } })}
                  >
                    Buscar agora
                  </Button>
                  <label className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={a.ativo}
                      onChange={(e) =>
                        mudar.mutate({ id: a.id, body: { ativo: e.target.checked } })
                      }
                    />
                    Acompanhar
                  </label>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {admin && (
        <form
          className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            criar.mutate()
          }}
        >
          <Campo rotulo="Nome do advogado" htmlFor="adv-nome" className="flex-1">
            <Texto id="adv-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </Campo>
          <Campo rotulo="Número da OAB" htmlFor="adv-oab" className="sm:w-40">
            <Texto
              id="adv-oab"
              inputMode="numeric"
              value={oab}
              onChange={(e) => setOab(e.target.value)}
            />
          </Campo>
          <Campo rotulo="UF" htmlFor="adv-uf" className="sm:w-20">
            <Texto
              id="adv-uf"
              maxLength={2}
              value={uf}
              onChange={(e) => setUf(e.target.value.toUpperCase())}
            />
          </Campo>
          <Button type="submit" disabled={!nome.trim() || !oab.trim() || criar.isPending}>
            <Plus />
            Acompanhar
          </Button>
        </form>
      )}
    </div>
  )
}
