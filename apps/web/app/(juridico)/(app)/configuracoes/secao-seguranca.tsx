'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import { formTrocarSenha, REGRA_SENHA } from '@/lib/senha'
import { Campo, Texto } from '../../_componentes/campos'
import { api, errosDosCampos, mensagemDeErro } from '../../_lib/api'
import { TituloSecao } from './titulo-secao'

// Trocar senha (POST /api/v1/auth/trocar-senha), mesmo schema da rota.
type Valores = z.infer<typeof formTrocarSenha>
const CAMPOS = ['senhaAtual', 'senha', 'confirmacao'] as const

export function SecaoSeguranca() {
  const form = useForm<Valores>({
    resolver: zodResolver(formTrocarSenha),
    defaultValues: { senhaAtual: '', senha: '', confirmacao: '' },
  })
  const erros = form.formState.errors

  const trocar = useMutation({
    mutationFn: (v: Valores) => api('/auth/trocar-senha', { body: v }),
    onSuccess: () => {
      form.reset()
      toast.success('Senha trocada. Outros aparelhos conectados precisam entrar de novo.')
    },
    onError: (e) => {
      const campos = errosDosCampos(e, CAMPOS)
      for (const c of CAMPOS) if (campos[c]) form.setError(c, { message: campos[c] })
      if (!CAMPOS.some((c) => campos[c])) toast.error(mensagemDeErro(e))
    },
  })

  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={form.handleSubmit((v) => trocar.mutate(v))}
      noValidate
    >
      <TituloSecao titulo="Segurança" sub="Trocar a senha de acesso." />
      <div className="grid max-w-md gap-3">
        <Campo rotulo="Senha atual" htmlFor="seg-atual" erro={erros.senhaAtual?.message}>
          <Texto
            id="seg-atual"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!erros.senhaAtual}
            {...form.register('senhaAtual')}
          />
        </Campo>
        <Campo
          rotulo="Senha nova"
          htmlFor="seg-nova"
          erro={erros.senha?.message}
          ajuda={REGRA_SENHA}
        >
          <Texto
            id="seg-nova"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!erros.senha}
            {...form.register('senha')}
          />
        </Campo>
        <Campo
          rotulo="Repita a senha nova"
          htmlFor="seg-confirma"
          erro={erros.confirmacao?.message}
        >
          <Texto
            id="seg-confirma"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!erros.confirmacao}
            {...form.register('confirmacao')}
          />
        </Campo>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Ao trocar, os outros aparelhos conectados saem e precisam entrar com a senha nova. Esqueceu
        a senha atual? Saia e use “Esqueci minha senha” na tela de entrada.
      </p>
      <div>
        <Button type="submit" disabled={trocar.isPending}>
          {trocar.isPending ? 'Trocando…' : 'Trocar senha'}
        </Button>
      </div>
    </form>
  )
}
