'use client'

import { useConversasAguardando, usePublicacoesNovas, useTarefas } from '../_lib/consultas'
import { Assistente } from './assistente'
import { MenuSuperior } from './menu-superior'
import { TemaDaConta } from './tema-da-conta'

// Moldura das telas: menu no topo e conteúdo até 1392 px (canvas de 18/12).
export function Moldura({ children }: { children: React.ReactNode }) {
  const hoje = useTarefas({ vencimento: 'hoje', concluida: false, limit: 1 })
  const aguardando = useConversasAguardando()
  const publicacoes = usePublicacoesNovas()
  const contadores = {
    tarefas: hoje.data?.meta.total,
    conversas: aguardando.data?.meta.total,
    publicacoes: publicacoes.data?.novas,
  }

  return (
    <div className="min-h-screen p-4 pb-24 md:p-6 md:pb-28">
      <TemaDaConta />
      <div className="mx-auto flex max-w-[1392px] flex-col gap-5">
        <MenuSuperior contadores={contadores} />
        <main className="flex min-w-0 flex-col gap-5">{children}</main>
      </div>
      <Assistente />
    </div>
  )
}
