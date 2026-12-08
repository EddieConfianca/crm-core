import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Início' }

export default function Inicio() {
  return (
    <header className="glass rounded-2xl px-5 py-4">
      <h1 className="text-[22px] font-semibold">Início</h1>
    </header>
  )
}
