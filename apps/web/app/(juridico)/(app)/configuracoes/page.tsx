import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaConfiguracoes } from './tela-configuracoes'

export const metadata: Metadata = { title: 'Configurações' }

export default function Configuracoes() {
  return (
    <Suspense>
      <TelaConfiguracoes />
    </Suspense>
  )
}
