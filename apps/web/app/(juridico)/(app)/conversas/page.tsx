import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaConversas } from './tela-conversas'

export const metadata: Metadata = { title: 'Conversas' }

export default function Conversas() {
  return (
    <Suspense>
      <TelaConversas />
    </Suspense>
  )
}
