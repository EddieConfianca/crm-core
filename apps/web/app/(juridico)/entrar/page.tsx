import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CartaoAcesso } from '../_componentes/cartao-acesso'
import { FormEntrar } from './form-entrar'

export const metadata: Metadata = { title: 'Entrar' }

export default function Entrar() {
  return (
    <CartaoAcesso titulo="Entrar" sub="Use o e-mail e a senha do escritório.">
      <Suspense>
        <FormEntrar />
      </Suspense>
    </CartaoAcesso>
  )
}
