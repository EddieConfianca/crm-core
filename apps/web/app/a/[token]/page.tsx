import type { Metadata } from 'next'
import { TelaAssinatura } from '@/components/assinatura/tela-assinatura'

// Link de assinatura do cliente (E9). Público: o token é a credencial.
export const metadata: Metadata = {
  title: 'Assinar documento',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function Pagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <TelaAssinatura token={token} />
}
