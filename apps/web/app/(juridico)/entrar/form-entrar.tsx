'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { api, mensagemDeErro } from '../_lib/api'

const schema = z.object({
  email: z.email('Informe um e-mail válido.'),
  senha: z.string().min(1, 'Informe a senha.'),
})

type Valores = z.infer<typeof schema>

/** Só aceita caminho interno (evita redirecionar para outro site). */
function destinoSeguro(para: string | null): string {
  if (para && para.startsWith('/') && !para.startsWith('//') && para !== '/entrar') return para
  return '/inicio'
}

export function FormEntrar() {
  const router = useRouter()
  const busca = useSearchParams()
  const [erro, setErro] = useState<string | null>(null)
  const form = useForm<Valores>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', senha: '' },
  })

  async function entrar(v: Valores) {
    setErro(null)
    try {
      await api('/auth/login', { body: v, semRedirecionar: true })
      router.replace(destinoSeguro(busca.get('para')))
      router.refresh()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(entrar)} className="flex flex-col gap-4" noValidate>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="username" autoFocus {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="senha"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Senha</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
        <Link
          href="/esqueci-senha"
          className="self-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Esqueci minha senha
        </Link>
      </form>
    </Form>
  )
}
