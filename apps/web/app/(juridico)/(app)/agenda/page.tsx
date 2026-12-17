import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TelaAgenda } from './tela-agenda'

export const metadata: Metadata = { title: 'Agenda' }

export default function Agenda() {
  return (
    <Suspense>
      <TelaAgenda />
    </Suspense>
  )
}
