import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Fundo } from '../_componentes/fundo'
import { FormEntrar } from './form-entrar'

export const metadata: Metadata = { title: 'Entrar' }

export default function Entrar() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Fundo />
      <section
        aria-labelledby="t-entrar"
        className="glass flex w-full max-w-sm flex-col gap-6 rounded-2xl p-7"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-[10px] bg-primary text-base font-bold text-primary-foreground">
            C
          </div>
          <div className="flex flex-col">
            <span className="text-base font-semibold">CRM Jurídico</span>
            <span className="text-xs text-muted-foreground">ColaresJur</span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <h1 id="t-entrar" className="text-xl font-semibold">
            Entrar
          </h1>
          <p className="text-sm text-muted-foreground">Use o e-mail e a senha do escritório.</p>
        </div>
        <Suspense>
          <FormEntrar />
        </Suspense>
      </section>
    </main>
  )
}
