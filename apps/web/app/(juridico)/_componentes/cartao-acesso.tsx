import { Fundo } from './fundo'

/** Cartão das telas sem sessão (entrar, esqueci e redefinir senha). */
export function CartaoAcesso({
  titulo,
  sub,
  children,
}: {
  titulo: string
  sub: string
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Fundo />
      <section
        aria-labelledby="t-acesso"
        className="glass flex w-full max-w-sm flex-col gap-6 rounded-[24px] p-7"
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
          <h1 id="t-acesso" className="text-xl font-semibold">
            {titulo}
          </h1>
          <p className="text-sm text-muted-foreground">{sub}</p>
        </div>
        {children}
      </section>
    </main>
  )
}
