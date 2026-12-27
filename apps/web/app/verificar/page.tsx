import type { Metadata } from 'next'
import { TelaVerificar } from '@/components/assinatura/tela-verificar'

// Verificação pública de documento assinado (E9).
export const metadata: Metadata = {
  title: 'Verificar documento assinado',
  robots: { index: false, follow: false },
}

export default async function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string }>
}) {
  const { codigo } = await searchParams
  return <TelaVerificar codigoInicial={codigo ?? ''} />
}
