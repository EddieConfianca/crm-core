import type { Metadata } from 'next'
import { FichaCliente } from './ficha-cliente'

export const metadata: Metadata = { title: 'Cliente' }

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <FichaCliente id={id} />
}
