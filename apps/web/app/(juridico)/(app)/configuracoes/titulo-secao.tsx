export function TituloSecao({
  titulo,
  sub,
  children,
}: {
  titulo: string
  sub: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start gap-2.5">
      <div>
        <h2 className="text-[17px] font-semibold">{titulo}</h2>
        <p className="text-[13px] text-muted-foreground">{sub}</p>
      </div>
      {children && <div className="ml-auto">{children}</div>}
    </div>
  )
}
