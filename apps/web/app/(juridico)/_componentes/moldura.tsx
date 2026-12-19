'use client'

import { Menu } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useConversasAguardando, useTarefas } from '../_lib/consultas'
import { BarraLateralJuridico } from './barra-lateral'
import { TemaDaConta } from './tema-da-conta'

export function Moldura({ children }: { children: React.ReactNode }) {
  const caminho = usePathname()
  const [menu, setMenu] = useState(false)
  const hoje = useTarefas({ vencimento: 'hoje', concluida: false, limit: 1 })
  const aguardando = useConversasAguardando()
  const contadores = { tarefas: hoje.data?.meta.total, conversas: aguardando.data?.meta.total }
  // Fecha o menu do celular ao trocar de página.
  useEffect(() => setMenu(false), [caminho])

  return (
    <div className="flex min-h-screen flex-col gap-5 p-4 md:flex-row md:p-5">
      <TemaDaConta />
      <div className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-[264px] shrink-0 md:block">
        <BarraLateralJuridico contadores={contadores} />
      </div>
      <div className="glass flex items-center gap-3 rounded-full px-3 py-2 md:hidden">
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetTrigger
            aria-label="Abrir menu"
            className="flex size-9 items-center justify-center rounded-full hover:bg-secondary"
          >
            <Menu className="size-5" />
          </SheetTrigger>
          <SheetContent side="left" className="w-72 border-0 bg-transparent p-2 shadow-none">
            <SheetTitle className="sr-only">Menu principal</SheetTitle>
            <BarraLateralJuridico contadores={contadores} />
          </SheetContent>
        </Sheet>
        <span className="font-semibold">CRM Jurídico</span>
      </div>
      <main className="flex min-w-0 flex-1 flex-col gap-5">{children}</main>
    </div>
  )
}
