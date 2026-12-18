'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { MARCADORES } from '@/lib/atendimento/textos'
import { Campo, Texto } from '../../_componentes/campos'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { useEu } from '../../_lib/consultas'
import { TituloSecao } from './titulo-secao'

// Textos padrão (18/12): respostas prontas para a conversa, da pessoa ou da equipe, e a
// saudação de cada um ao assumir uma conversa (enviada sozinha no modo Autônomo).

interface TextoPadrao {
  id: string
  titulo: string
  texto: string
  saudacao: boolean
  daEquipe: boolean
}

const CHAVE = ['atendimento', 'textos'] as const

interface Rascunho {
  titulo: string
  texto: string
  saudacao: boolean
  daEquipe: boolean
}

const VAZIO: Rascunho = { titulo: '', texto: '', saudacao: false, daEquipe: false }

export function SecaoTextos() {
  const eu = useEu()
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const qc = useQueryClient()
  const lista = useQuery({
    queryKey: CHAVE,
    queryFn: () => api<{ data: TextoPadrao[] }>('/atendimento/textos'),
  })
  const [editando, setEditando] = useState<string | 'novo' | null>(null)

  const salvar = useMutation({
    mutationFn: ({ id, r }: { id: string | 'novo'; r: Rascunho }) =>
      id === 'novo'
        ? api('/atendimento/textos', { body: r })
        : api(`/atendimento/textos/${id}`, {
            method: 'PATCH',
            body: { titulo: r.titulo, texto: r.texto, saudacao: r.saudacao },
          }),
    onSuccess: () => {
      toast.success('Texto salvo.')
      setEditando(null)
      qc.invalidateQueries({ queryKey: CHAVE })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const apagar = useMutation({
    mutationFn: (id: string) => api(`/atendimento/textos/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Texto apagado.')
      qc.invalidateQueries({ queryKey: CHAVE })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Textos padrão"
        sub="Respostas prontas para usar nas conversas (botão de textos ao lado do Enviar). Marque um texto seu como saudação: ao assumir uma conversa, ele vai pronto para o campo (modo Manual) ou sai sozinho (modo Autônomo)."
      >
        {editando !== 'novo' && (
          <Button size="sm" onClick={() => setEditando('novo')}>
            Novo texto
          </Button>
        )}
      </TituloSecao>

      <p className="text-[13px] text-muted-foreground">
        Marcadores que o CRM preenche:{' '}
        {MARCADORES.map((m, i) => (
          <span key={m.chave}>
            <code className="rounded bg-slate-900/[0.05] px-1">{m.chave}</code> ({m.descricao})
            {i < MARCADORES.length - 1 ? ', ' : '.'}
          </span>
        ))}
      </p>

      {editando === 'novo' && (
        <FormTexto
          inicial={{
            ...VAZIO,
            titulo: lista.data?.data.length ? '' : 'Saudação',
            texto: lista.data?.data.length
              ? ''
              : 'Oi, {primeiro_nome}! Aqui é {meu_nome}, do escritório {escritorio}. Vou continuar seu atendimento por aqui.',
            saudacao: !lista.data?.data.some((t) => t.saudacao && !t.daEquipe),
          }}
          podeEquipe={admin}
          salvando={salvar.isPending}
          aoSalvar={(r) => salvar.mutate({ id: 'novo', r })}
          aoCancelar={() => setEditando(null)}
        />
      )}

      {lista.isPending ? (
        <Carregando linhas={3} />
      ) : lista.isError ? (
        <Vazio>{mensagemDeErro(lista.error)}</Vazio>
      ) : !lista.data.data.length && editando !== 'novo' ? (
        <Vazio>Nenhum texto ainda. Comece pela sua saudação.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.data.data.map((t) =>
            editando === t.id ? (
              <li key={t.id}>
                <FormTexto
                  inicial={t}
                  podeEquipe={false}
                  salvando={salvar.isPending}
                  aoSalvar={(r) => salvar.mutate({ id: t.id, r })}
                  aoCancelar={() => setEditando(null)}
                />
              </li>
            ) : (
              <li
                key={t.id}
                className="flex items-start gap-3 rounded-xl border border-slate-900/[0.08] p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                    {t.titulo}
                    {t.saudacao && (
                      <span className="rounded-md bg-emerald-50 px-1.5 text-[11px] font-medium text-emerald-800">
                        Saudação ao assumir
                      </span>
                    )}
                    {t.daEquipe && (
                      <span className="rounded-md bg-slate-900/[0.05] px-1.5 text-[11px] font-medium text-slate-600">
                        Equipe
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] whitespace-pre-wrap text-muted-foreground">
                    {t.texto}
                  </p>
                </div>
                {(!t.daEquipe || admin) && (
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditando(t.id)}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={apagar.isPending}
                      onClick={() => apagar.mutate(t.id)}
                    >
                      Apagar
                    </Button>
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  )
}

function FormTexto({
  inicial,
  podeEquipe,
  salvando,
  aoSalvar,
  aoCancelar,
}: {
  inicial: Rascunho
  podeEquipe: boolean
  salvando: boolean
  aoSalvar: (r: Rascunho) => void
  aoCancelar: () => void
}) {
  const [r, setR] = useState<Rascunho>(inicial)
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-white/60 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!r.titulo.trim() || !r.texto.trim()) {
          toast.error('Preencha o título e o texto.')
          return
        }
        aoSalvar({ ...r, titulo: r.titulo.trim(), texto: r.texto.trim() })
      }}
    >
      <Campo rotulo="Título" htmlFor="tp-titulo">
        <Texto
          id="tp-titulo"
          maxLength={80}
          value={r.titulo}
          onChange={(e) => setR({ ...r, titulo: e.target.value })}
          placeholder="Ex.: Pedir documentos"
        />
      </Campo>
      <Campo rotulo="Texto" htmlFor="tp-texto">
        <textarea
          id="tp-texto"
          rows={4}
          maxLength={4000}
          value={r.texto}
          onChange={(e) => setR({ ...r, texto: e.target.value })}
          className="rounded-xl border border-slate-900/[0.08] bg-white/70 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40"
        />
      </Campo>
      <div className="flex flex-wrap gap-4 text-[13px]">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={r.saudacao}
            disabled={r.daEquipe}
            onChange={(e) => setR({ ...r, saudacao: e.target.checked })}
          />
          Minha saudação ao assumir uma conversa
        </label>
        {podeEquipe && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={r.daEquipe}
              onChange={(e) =>
                setR({
                  ...r,
                  daEquipe: e.target.checked,
                  saudacao: e.target.checked ? false : r.saudacao,
                })
              }
            />
            Da equipe toda
          </label>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={salvando}>
          Salvar
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
