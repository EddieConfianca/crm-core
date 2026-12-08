import type { Metadata } from 'next'
import { FichaAtendimento } from './ficha-atendimento'

export const metadata: Metadata = { title: 'Atendimento' }

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <FichaAtendimento id={id} />
}
