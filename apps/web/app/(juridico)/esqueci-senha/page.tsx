import type { Metadata } from 'next'
import { CartaoAcesso } from '../_componentes/cartao-acesso'
import { FormEsqueci } from './form-esqueci'

export const metadata: Metadata = { title: 'Esqueci minha senha' }

export default function EsqueciSenha() {
  return (
    <CartaoAcesso
      titulo="Esqueci minha senha"
      sub="Informe o e-mail de acesso. Mandamos um link para criar uma senha nova."
    >
      <FormEsqueci />
    </CartaoAcesso>
  )
}
