'use client'

import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { useState } from 'react'
import { Chip } from '@/components/assinatura/pecas'
import { api } from '../../_lib/api'
import { chaves } from '../../_lib/consultas'
import type { EnvioAssinatura } from '../../_lib/tipos'
import { Carregando, Painel, Vazio } from '../ui'
import { DetalheAssinatura } from './detalhe-assinatura'
import { EnviarAssinatura, type AtendimentoParaAssinar } from './enviar-assinatura'

/** Cartão "Documentos" da ficha (prancha "Assinatura · escritório"): envios e o botão de enviar. */
export function DocumentosDoCliente({
  cliente,
  atendimentos,
}: {
  cliente: { id: string; nome: string }
  atendimentos: AtendimentoParaAssinar[]
}) {
  const [enviando, setEnviando] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)
  const lista = useQuery({
    queryKey: [...chaves.assinaturas, 'do-contato', cliente.id],
    queryFn: () =>
      api<{ data: EnvioAssinatura[] }>('/assinaturas/envelopes', {
        query: { contatoId: cliente.id },
      }),
  })
  const envios = (lista.data?.data ?? []).filter((e) => e.status !== 'cancelado')

  return (
    <Painel
      id="documentos"
      titulo="Documentos"
      acoes={
        <button
          type="button"
          onClick={() => setEnviando(true)}
          className="px-1 text-xs font-semibold text-accent-foreground hover:underline"
        >
          + Enviar para assinatura
        </button>
      }
    >
      {lista.isPending ? (
        <Carregando linhas={1} />
      ) : !envios.length ? (
        <Vazio>Nenhum documento enviado.</Vazio>
      ) : (
        <ul className="flex flex-col">
          {envios.map((e) => (
            <li key={e.id} className="border-t border-[#EFEEF3] first:border-t-0">
              <button
                type="button"
                onClick={() => setAberto(e.id)}
                className="flex w-full items-center gap-3 rounded-[12px] px-1 py-3 text-left outline-none hover:bg-[#F7F6FA] focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <FileText className="size-4 shrink-0 text-[#6B6A75]" />
                <span className="min-w-0 flex-1 text-sm leading-snug">{e.titulo}</span>
                <Chip tom={e.rotulo.tom}>{e.rotulo.texto}</Chip>
              </button>
            </li>
          ))}
        </ul>
      )}
      <EnviarAssinatura
        cliente={cliente}
        atendimentos={atendimentos}
        aberto={enviando}
        aoFechar={() => setEnviando(false)}
        aoEnviar={(id) => {
          setEnviando(false)
          setAberto(id)
        }}
      />
      <DetalheAssinatura id={aberto} aoFechar={() => setAberto(null)} />
    </Painel>
  )
}
