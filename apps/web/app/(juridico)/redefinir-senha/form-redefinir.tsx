'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { formNovaSenha, REGRA_SENHA } from '@/lib/senha'
import { api, errosDosCampos, mensagemDeErro } from '../_lib/api'

// O link do e-mail traz ?token=<token_hash>. A troca é feita pelo servidor
// (POST /api/v1/auth/redefinir-senha), com o mesmo schema deste formulário.
type Valores = z.infer<typeof formNovaSenha>

export function FormRedefinir() {
  const router = useRouter()
  const token = useSearchParams().get('token')
  const [erro, setErro] = useState<string | null>(null)
  const [linkVencido, setLinkVencido] = useState(false)
  const form = useForm<Valores>({
    resolver: zodResolver(formNovaSenha),
    defaultValues: { senha: '', confirmacao: '' },
  })

  if (!token || linkVencido) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm leading-relaxed">
          {erro ?? 'Este link está incompleto. Abra de novo o link do e-mail ou peça um novo.'}
        </p>
        <Button asChild>
          <Link href="/esqueci-senha">Pedir link novo</Link>
        </Button>
        <Link
          href="/entrar"
          className="self-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Voltar para entrar
        </Link>
      </div>
    )
  }

  async function salvar(v: Valores) {
    setErro(null)
    try {
      await api('/auth/redefinir-senha', { body: { token, ...v }, semRedirecionar: true })
      toast.success('Senha nova salva.')
      router.replace('/inicio')
      router.refresh()
    } catch (e) {
      const campos = errosDosCampos(e, ['token', 'senha', 'confirmacao'] as const)
      if (campos.token) {
        setErro(campos.token)
        setLinkVencido(true)
        return
      }
      if (campos.senha) form.setError('senha', { message: campos.senha })
      if (campos.confirmacao) form.setError('confirmacao', { message: campos.confirmacao })
      if (!campos.senha && !campos.confirmacao) setErro(mensagemDeErro(e))
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(salvar)} className="flex flex-col gap-4" noValidate>
        <FormField
          control={form.control}
          name="senha"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Senha nova</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" autoFocus {...field} />
              </FormControl>
              {!form.formState.errors.senha && <FormDescription>{REGRA_SENHA}</FormDescription>}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmacao"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Repita a senha nova</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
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
          {form.formState.isSubmitting ? 'Salvando…' : 'Salvar senha nova'}
        </Button>
      </form>
    </Form>
  )
}
