import type { Metadata } from 'next'
import { Outfit } from 'next/font/google'
import '@fontsource-variable/inter'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

// Fonte dos títulos e números grandes (visual grafite + violeta).
const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--fonte-outfit',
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
