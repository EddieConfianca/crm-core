/** Fundo cinza-claro com um brilho leve da cor da marca no alto (visual grafite + violeta). */
export function Fundo() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute top-[-260px] left-[-160px] size-[620px] rounded-full bg-[var(--accent)] opacity-70 blur-[120px]" />
    </div>
  )
}
