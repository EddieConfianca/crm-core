import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaTarefas } from './tela-tarefas'

export const metadata: Metadata = { title: 'Tarefas' }

export default function Tarefas() {
  return (
    <Suspense>
      <TelaTarefas />
    </Suspense>
  )
}
