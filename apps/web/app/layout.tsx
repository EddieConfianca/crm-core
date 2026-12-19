import type { Metadata } from 'next'
import localFont from 'next/font/local'
import '@fontsource-variable/inter'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

// Fonte dos títulos e números grandes (visual grafite + violeta). Arquivo no próprio repositório
// (licença OFL em app/fontes): o build não depende de baixar do Google.
const outfit = localFont({
  src: './fontes/Outfit-variavel.ttf',
  weight: '100 900',
  variable: '--fonte-outfit',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'CRM Jurídico',
  description: 'CRM Jurídico da ColaresJur',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={outfit.variable}>
      <body className="antialiased">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  )
}
