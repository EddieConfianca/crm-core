'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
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
import { emailAcesso } from '@/lib/senha'
import { api, errosDosCampos, mensagemDeErro } from '../_lib/api'

// Mesmo schema da rota POST /api/v1/auth/esqueci-senha.
const schema = z.object({ email: emailAcesso })
type Valores = z.input<typeof schema>

export function FormEsqueci() {
  const [erro, setErro] = useState<string | null>(null)
  const [enviado, setEnviado] = useState<string | null>(null)
  const form = useForm<Valores, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  async function pedir(v: z.output<typeof schema>) {
    setErro(null)
    try {
      const r = await api<{ mensagem: string }>('/auth/esqueci-senha', {
        body: v,
        semRedirecionar: true,
      })
      setEnviado(r.mensagem)
    } catch (e) {
      const campos = errosDosCampos(e, ['email'] as const)
      if (campos.email) form.setError('email', { message: campos.email })
      else setErro(mensagemDeErro(e))
    }
  }

  if (enviado) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm leading-relaxed">
          {enviado}
        </p>
        <p className="text-sm text-muted-foreground">
          Não chegou em alguns minutos? Confira a caixa de spam ou peça de novo.
        </p>
        <div className="flex flex-col gap-2">
          <Button asChild>
            <Link href="/entrar">Voltar para entrar</Link>
          </Button>
          <Button type="button" variant="ghost" onClick={() => setEnviado(null)}>
            Pedir de novo
          </Button>
        </div>
      </div>
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(pedir)} className="flex flex-col gap-4" noValidate>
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
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Enviando…' : 'Enviar link'}
        </Button>
        <Link
          href="/entrar"
          className="self-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Voltar para entrar
        </Link>
      </form>
    </Form>
  )
}
