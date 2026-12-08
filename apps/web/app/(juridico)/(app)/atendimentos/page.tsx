import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaAtendimentos } from './tela-atendimentos'

export const metadata: Metadata = { title: 'Atendimentos' }

export default function Atendimentos() {
  return (
    <Suspense>
      <TelaAtendimentos />
    </Suspense>
  )
}
