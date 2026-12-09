import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CartaoAcesso } from '../_componentes/cartao-acesso'
import { FormRedefinir } from './form-redefinir'

export const metadata: Metadata = { title: 'Criar senha nova' }

export default function RedefinirSenha() {
  return (
    <CartaoAcesso titulo="Criar senha nova" sub="Escolha a senha nova e digite duas vezes.">
      <Suspense>
        <FormRedefinir />
      </Suspense>
    </CartaoAcesso>
  )
}
