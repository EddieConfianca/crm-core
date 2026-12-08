/** Manchas desfocadas atrás do vidro (protótipos de 06/12). */
export function Fundo() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute top-[-200px] left-[200px] size-[560px] rounded-full bg-[var(--mancha-1)] opacity-60 blur-[100px]" />
      <div className="absolute right-[-120px] bottom-[-140px] size-[460px] rounded-full bg-[var(--mancha-2)] opacity-90 blur-[90px]" />
    </div>
  )
}
