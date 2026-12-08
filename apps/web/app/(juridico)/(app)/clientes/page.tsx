import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaClientes } from './tela-clientes'

export const metadata: Metadata = { title: 'Clientes' }

export default function Clientes() {
  return (
    <Suspense>
      <TelaClientes />
    </Suspense>
  )
}
