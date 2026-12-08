'use client'

import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Pagina } from '../_lib/api'
import { chaves } from '../_lib/consultas'
import type { Cliente } from '../_lib/tipos'
import { estiloCampo } from './campos'

/** Campo de busca de cliente com lista de sugestões (combobox simples). */
export function BuscaCliente({
  id,
  valor,
  aoMudar,
}: {
  id: string
  valor: { id: string; nome: string } | null
  aoMudar: (c: { id: string; nome: string } | null) => void
}) {
  const [texto, setTexto] = useState('')
  const [termo, setTermo] = useState('')
  const [aberta, setAberta] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setTermo(texto.trim()), 250)
    return () => clearTimeout(t)
  }, [texto])

  const r = useQuery({
    queryKey: [...chaves.clientes, 'busca', termo],
    queryFn: () => api<Pagina<Cliente>>('/contatos', { query: { q: termo, limit: 8 } }),
    enabled: aberta && termo.length >= 2,
  })

  if (valor) {
    return (
      <div className={`${estiloCampo} flex items-center justify-between`}>
        <span className="truncate">{valor.nome}</span>
        <button
          type="button"
          aria-label="Trocar cliente"
          onClick={() => aoMudar(null)}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  const itens = r.data?.data ?? []
  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={aberta && itens.length > 0}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        className={estiloCampo}
        placeholder="Buscar cliente"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          setAberta(true)
        }}
        onFocus={() => setAberta(true)}
        onBlur={() => setTimeout(() => setAberta(false), 150)}
      />
      {aberta && termo.length >= 2 && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg"
        >
          {itens.length === 0 && (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">
              {r.isFetching ? 'Buscando…' : 'Nenhum cliente encontrado.'}
            </li>
          )}
          {itens.map((c) => (
            <li
              key={c.id}
              role="option"
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                aoMudar({ id: c.id, nome: c.nome })
                setTexto('')
              }}
              className="cursor-pointer rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              {c.nome}
              {c.telefonePrincipal && (
                <span className="ml-2 text-xs text-muted-foreground">
                  {c.telefonePrincipal.formatado}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
