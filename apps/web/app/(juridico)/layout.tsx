import type { Metadata } from 'next'
import { FiltroVidro } from './_componentes/filtro-vidro'
import { Provedores } from './_componentes/provedores'

export const metadata: Metadata = {
  title: { default: 'CRM Jurídico', template: '%s · CRM Jurídico' },
}

export default function LayoutJuridico({ children }: { children: React.ReactNode }) {
  return (
    <Provedores>
      <FiltroVidro />
      {children}
    </Provedores>
  )
}
