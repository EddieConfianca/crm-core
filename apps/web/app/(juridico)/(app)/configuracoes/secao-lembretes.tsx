'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo, Selecao } from '../../_componentes/campos'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { useEu } from '../../_lib/consultas'
import { TituloSecao } from './titulo-secao'

// Lembretes (follow-up) por funil (18/12): quando a equipe devolve a conversa ao bot e a
// pessoa não responde, a Deyzi manda estes lembretes; acabou sem resposta, a conversa encerra e
// o atendimento vai para Perdido. A pessoa respondeu: a Deyzi retoma.

interface Lembrete {
  horas: number
  texto: string
}

interface Funil {
  pipelineId: string
  nome: string
  personalizado: boolean
  ativo: boolean
  lembretes: Lembrete[]
}

const CHAVE = ['atendimento', 'follow-up'] as const
const INTERVALOS = [2, 4, 12, 24, 48, 72, 168]

const rotuloHoras = (h: number) =>
  h % 24 === 0 ? `${h / 24} dia${h > 24 ? 's' : ''}` : `${h} hora${h > 1 ? 's' : ''}`

export function SecaoLembretes() {
  const eu = useEu()
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const lista = useQuery({
    queryKey: CHAVE,
    queryFn: () => api<{ data: Funil[] }>('/atendimento/follow-up'),
  })

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Lembretes (follow-up)"
        sub="Quando você devolve uma conversa ao bot e a pessoa não responde, a Deyzi manda estes lembretes. Sem resposta depois do último, a conversa é encerrada e o atendimento vai para Perdido. Se a pessoa responder, a Deyzi retoma. Instagram e Facebook: a Meta só deixa mandar até 24 h depois da última mensagem da pessoa; depois disso vira tarefa para a equipe."
      />
      {lista.isPending ? (
        <Carregando linhas={3} />
      ) : lista.isError ? (
        <Vazio>{mensagemDeErro(lista.error)}</Vazio>
      ) : (
        lista.data.data.map((f) => (
          <CartaoFunil
            key={`${f.pipelineId}-${JSON.stringify(f.lembretes)}-${f.ativo}`}
            funil={f}
            podeEditar={admin}
          />
        ))
      )}
    </div>
  )
}

function CartaoFunil({ funil, podeEditar }: { funil: Funil; podeEditar: boolean }) {
  const qc = useQueryClient()
  const [ativo, setAtivo] = useState(funil.ativo)
  const [lembretes, setLembretes] = useState<Lembrete[]>(funil.lembretes)
  const mudou =
    ativo !== funil.ativo || JSON.stringify(lembretes) !== JSON.stringify(funil.lembretes)

  const salvar = useMutation({
    mutationFn: () =>
      api(`/atendimento/follow-up/${funil.pipelineId}`, {
        method: 'PUT',
        body: { ativo, lembretes: lembretes.map((l) => ({ ...l, texto: l.texto.trim() })) },
      }),
    onSuccess: () => {
      toast.success('Lembretes salvos. Valem para as próximas conversas devolvidas ao bot.')
      qc.invalidateQueries({ queryKey: CHAVE })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const mudar = (i: number, l: Partial<Lembrete>) =>
    setLembretes(lembretes.map((x, j) => (j === i ? { ...x, ...l } : x)))

  return (
    <fieldset
      disabled={!podeEditar}
      className="flex flex-col gap-3 rounded-xl border border-slate-900/[0.08] p-4"
    >
      <legend className="sr-only">Funil {funil.nome}</legend>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">{funil.nome}</span>
        {!funil.personalizado && (
          <span className="text-[12px] text-muted-foreground">usando o padrão</span>
        )}
        <label className="ml-auto flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          Mandar lembretes
        </label>
      </div>

      {ativo && (
        <ol className="flex flex-col gap-2.5">
          {lembretes.map((l, i) => (
            <li key={i} className="flex flex-col gap-2 rounded-lg bg-white/60 p-3 sm:flex-row">
              <Campo
                rotulo={i === 0 ? 'Depois de devolver' : 'Depois do anterior'}
                htmlFor={`fu-${funil.pipelineId}-${i}`}
              >
                <Selecao
                  id={`fu-${funil.pipelineId}-${i}`}
                  value={l.horas}
                  onChange={(e) => mudar(i, { horas: Number(e.target.value) })}
                >
                  {[...new Set([...INTERVALOS, l.horas])]
                    .sort((a, b) => a - b)
                    .map((h) => (
                      <option key={h} value={h}>
                        {rotuloHoras(h)}
                      </option>
                    ))}
                </Selecao>
              </Campo>
              <Campo rotulo={`${i + 1}º lembrete`} htmlFor={`fu-t-${funil.pipelineId}-${i}`}>
                <textarea
                  id={`fu-t-${funil.pipelineId}-${i}`}
                  rows={2}
                  maxLength={1000}
                  value={l.texto}
                  onChange={(e) => mudar(i, { texto: e.target.value })}
                  className="w-full rounded-xl border border-slate-900/[0.08] bg-white/70 px-3 py-2 text-sm outline-none focus:border-primary/40 sm:min-w-80"
                />
              </Campo>
              {podeEditar && lembretes.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="self-end"
                  aria-label={`Tirar o ${i + 1}º lembrete`}
                  onClick={() => setLembretes(lembretes.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}

      {ativo && (
        <p className="text-[12px] text-muted-foreground">
          Sem resposta {rotuloHoras(lembretes.at(-1)?.horas ?? 24)} depois do último lembrete, a
          conversa é encerrada. Marcadores: {'{primeiro_nome}'}, {'{escritorio}'}.
        </p>
      )}

      {podeEditar && (
        <div className="flex flex-wrap gap-2">
          {ativo && lembretes.length < 6 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setLembretes([...lembretes, { horas: 24, texto: 'Oi, {primeiro_nome}! ' }])
              }
            >
              <Plus /> Lembrete
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!mudou || salvar.isPending || lembretes.some((l) => !l.texto.trim())}
            onClick={() => salvar.mutate()}
          >
            Salvar
          </Button>
        </div>
      )}
    </fieldset>
  )
}
