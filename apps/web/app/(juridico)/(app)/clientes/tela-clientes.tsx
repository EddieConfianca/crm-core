'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Selecao } from '../../_componentes/campos'
import { Carregando, Selo, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { api, type Pagina } from '../../_lib/api'
import {
  chaves,
  useBeneficios,
  useEu,
  useNomeDoUsuario,
  useResponsaveis,
} from '../../_lib/consultas'
import { diaRelativo, primeiroNome } from '../../_lib/formato'
import { ORIGENS, textoOrigem } from '../../_lib/rotulos'
import type { Cliente } from '../../_lib/tipos'
import { NovoCliente } from './novo-cliente'

const POR_PAGINA = 25

export function TelaClientes() {
  const router = useRouter()
  const caminho = usePathname()
  const busca = useSearchParams()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const nomeDe = useNomeDoUsuario()
  const beneficios = useBeneficios()
  const responsaveis = useResponsaveis()

  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [origem, setOrigem] = useState('')
  const [servicoId, setServicoId] = useState('')
  const [responsavelId, setResponsavelId] = useState('')
  const [pagina, setPagina] = useState(1)
  const novo = busca.get('novo') === '1'

  // Espera a pessoa parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim())
      setPagina(1)
    }, 300)
    return () => clearTimeout(t)
  }, [texto])

  const query = {
    q,
    origem,
    servicoId,
    responsavelId,
    page: pagina,
    limit: POR_PAGINA,
    orderBy: 'criadoEm',
    order: 'desc',
  }
  const lista = useQuery({
    queryKey: [...chaves.clientes, 'lista', query],
    queryFn: () => api<Pagina<Cliente>>('/contatos', { query }),
    placeholderData: keepPreviousData,
  })

  function abrirNovo(aberto: boolean) {
    const p = new URLSearchParams(busca.toString())
    if (aberto) p.set('novo', '1')
    else p.delete('novo')
    const s = p.toString()
    router.replace(s ? `${caminho}?${s}` : caminho, { scroll: false })
  }

  const meta = lista.data?.meta
  const filtro = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    setter(e.target.value)
    setPagina(1)
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.02em]">
            Clientes
          </h1>
          {meta && <Selo>{meta.total}</Selo>}
        </div>
        <label className="vidro flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-full px-3.5 focus-within:ring-[3px] focus-within:ring-ring/50">
          <Search className="size-4 text-muted-foreground" />
          <input
            aria-label="Buscar clientes"
            placeholder="Buscar por nome, telefone ou e-mail"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <Selecao aria-label="Origem" value={origem} onChange={filtro(setOrigem)} className="w-auto">
          <option value="">Origem</option>
          {Object.entries(ORIGENS).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </Selecao>
        <Selecao
          aria-label="Benefício"
          value={servicoId}
          onChange={filtro(setServicoId)}
          className="w-auto"
        >
          <option value="">Benefício</option>
          {beneficios.data?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nome}
            </option>
          ))}
        </Selecao>
        <Selecao
          aria-label="Responsável"
          value={responsavelId}
          onChange={filtro(setResponsavelId)}
          className="w-auto"
        >
          <option value="">Responsável</option>
          {responsaveis.data?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </Selecao>
        <Button onClick={() => abrirNovo(true)}>
          <Plus />
          Novo cliente
        </Button>
      </header>

      <section
        aria-label="Lista de clientes"
        className="glass flex flex-col gap-3 rounded-[24px] p-4"
      >
        {lista.isPending ? (
          <Carregando linhas={6} />
        ) : !lista.data?.data.length ? (
          <Vazio>
            {q || origem || servicoId || responsavelId
              ? 'Nenhum cliente encontrado com esses filtros.'
              : 'Nenhum cliente ainda. Cadastre o primeiro em "Novo cliente".'}
          </Vazio>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-field">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-3 py-2.5">Nome</th>
                  <th className="px-3 py-2.5">Telefone principal</th>
                  <th className="px-3 py-2.5">Benefícios</th>
                  <th className="px-3 py-2.5">Origem</th>
                  <th className="px-3 py-2.5">Responsável</th>
                  <th className="px-3 py-2.5">Última tarefa</th>
                </tr>
              </thead>
              <tbody>
                {lista.data.data.map((c) => (
                  <tr key={c.id} className="border-t border-border hover:bg-accent/40">
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/clientes/${c.id}`}
                        className="font-medium text-primary hover:text-primary-hover"
                      >
                        {c.nome}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-foreground/80">
                      {c.telefonePrincipal?.formatado ?? '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap gap-1">
                        {c.servicos.slice(0, 1).map((s) => (
                          <SeloBeneficio key={s.id} nome={s.nome} cor={s.cor} />
                        ))}
                        {c.servicos.length > 1 && <Selo>+{c.servicos.length - 1}</Selo>}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-foreground/80">{textoOrigem(c)}</td>
                    <td className="px-3 py-2.5 text-foreground/80">
                      {primeiroNome(nomeDe(c.responsavelId) ?? '—')}
                    </td>
                    <td className="px-3 py-2.5 text-foreground/80">
                      {diaRelativo(c.ultimaAtividade, fuso)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.total > 0 && (
          <div className="flex items-center justify-between text-[13px] text-muted-foreground">
            <span>
              Mostrando {lista.data?.data.length} de {meta.total}
            </span>
            <span className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => p - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagina >= meta.totalPages}
                onClick={() => setPagina((p) => p + 1)}
              >
                Próxima
              </Button>
            </span>
          </div>
        )}
      </section>

      <NovoCliente aberto={novo} aoFechar={() => abrirNovo(false)} />
    </>
  )
}
