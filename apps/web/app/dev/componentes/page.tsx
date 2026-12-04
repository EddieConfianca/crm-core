import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Vitrine } from './vitrine'

export const metadata: Metadata = {
  title: 'Componentes — CRM Core',
  robots: { index: false, follow: false },
}

// Vitrine de desenvolvimento: só existe fora de produção.
export default function PaginaComponentes() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <Vitrine />
}
