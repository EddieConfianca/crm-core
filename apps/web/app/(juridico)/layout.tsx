import type { Metadata } from 'next'
import { Provedores } from './_componentes/provedores'

export const metadata: Metadata = {
  title: { default: 'CRM Jurídico', template: '%s · CRM Jurídico' },
}

export default function LayoutJuridico({ children }: { children: React.ReactNode }) {
  return <Provedores>{children}</Provedores>
}
