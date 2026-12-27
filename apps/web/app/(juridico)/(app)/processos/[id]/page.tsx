import type { Metadata } from 'next'
import { TelaProcesso } from './tela-processo'

export const metadata: Metadata = { title: 'Processo' }

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <TelaProcesso id={id} />
}
