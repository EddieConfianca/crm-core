import type { Metadata } from 'next'
import { TelaInicio } from './tela-inicio'

export const metadata: Metadata = { title: 'Início' }

export default function Inicio() {
  return <TelaInicio />
}
