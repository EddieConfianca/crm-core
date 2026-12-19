'use client'

import { useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Campo, Texto } from '../../../_componentes/campos'
import { api, mensagemDeErro } from '../../../_lib/api'
import { chaves } from '../../../_lib/consultas'
import type { Tarefa } from '../../../_lib/tipos'

const RESULTADOS = [
  ['respondeu', 'Respondeu'],
  ['agendou', 'Agendou'],
  ['pediu_preco', 'Pediu preço'],
  ['sem_interesse', 'Sem interesse'],
  ['outro', 'Outro'],
] as const

/**
 * Registro rápido da conversa: grava uma tarefa de WhatsApp já concluída com o resultado e,
 * se houver próxima ação, uma tarefa nova com a data de retorno.
 */
export function RegistroRapido({
  contatoId,
  aoFechar,
}: {
  contatoId: string
  aoFechar: () => void
}) {
  const qc = useQueryClient()
  const [resultado, setResultado] = useState<string>('respondeu')
  const [resumo, setResumo] = useState('')
  const [proxima, setProxima] = useState('')
  const [retorno, setRetorno] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    setSalvando(true)
    try {
      const rotulo = RESULTADOS.find(([v]) => v === resultado)?.[1] ?? 'Conversa'
      const t = await api<Tarefa>('/atividades', {
        body: {
          tipo: 'whatsapp',
          titulo: resumo.trim() || `Conversa: ${rotulo.toLowerCase()}`,
          contatoId,
        },
      })
      await api(`/atividades/${t.id}/concluir`, { body: { resultado } })
      if (proxima.trim()) {
        await api('/atividades', {
          body: {
            tipo: 'tarefa',
            titulo: proxima.trim(),
            contatoId,
            // Data sem hora: 9h no horário de quem registra.
            dataVencimento: retorno ? new Date(`${retorno}T09:00`).toISOString() : null,
          },
        })
      }
      qc.invalidateQueries({ queryKey: chaves.tarefas })
      qc.invalidateQueries({ queryKey: chaves.clientes })
      toast.success('Conversa registrada.')
      aoFechar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section aria-labelledby="t-reg" className="glass flex flex-col gap-3 rounded-[24px] p-4">
      <div className="flex items-center">
        <h2 id="t-reg" className="text-base font-semibold">
          Registro rápido da conversa
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={aoFechar}
          aria-label="Fechar registro"
        >
          <X />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Resultado">
        {RESULTADOS.map(([v, r]) => (
          <Button
            key={v}
            type="button"
            role="radio"
            aria-checked={resultado === v}
            variant="outline"
            size="sm"
            onClick={() => setResultado(v)}
            className={cn(resultado === v && 'border-primary bg-accent text-accent-foreground')}
          >
            {r}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_2fr_1fr]">
        <Campo rotulo="Resumo" htmlFor="rr-resumo">
          <Texto
            id="rr-resumo"
            placeholder="O que foi conversado"
            value={resumo}
            onChange={(e) => setResumo(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Próxima ação" htmlFor="rr-prox">
          <Texto
            id="rr-prox"
            placeholder="Ex.: enviar lista de documentos"
            value={proxima}
            onChange={(e) => setProxima(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Data de retorno" htmlFor="rr-data">
          <Texto
            id="rr-data"
            type="date"
            value={retorno}
            onChange={(e) => setRetorno(e.target.value)}
          />
        </Campo>
      </div>
      <Button className="self-start" onClick={salvar} disabled={salvando}>
        Salvar registro
      </Button>
    </section>
  )
}
