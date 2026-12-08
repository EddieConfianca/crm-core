import { Fundo } from '../_componentes/fundo'
import { Moldura } from '../_componentes/moldura'

// Páginas logadas do CRM Jurídico: barra lateral + conteúdo. O middleware garante a sessão.
export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Fundo />
      <Moldura>{children}</Moldura>
    </>
  )
}
