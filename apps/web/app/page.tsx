import { redirect } from 'next/navigation'

// A raiz leva ao Início (o middleware manda para /entrar sem sessão).
export default function Raiz() {
  redirect('/inicio')
}
