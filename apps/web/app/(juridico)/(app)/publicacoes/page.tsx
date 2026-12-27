import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaPublicacoes } from './tela-publicacoes'

export const metadata: Metadata = { title: 'Publicações' }

export default function Publicacoes() {
  return (
    <Suspense>
      <TelaPublicacoes />
    </Suspense>
  )
}
