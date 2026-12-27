'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Chip, Interruptor, botaoGrafite } from '@/components/assinatura/pecas'
import { cn } from '@/lib/utils'
import { AreaTexto, Campo, Texto } from '../../_componentes/campos'
import { Carregando } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useEu } from '../../_lib/consultas'
import type { ModeloAssinatura, TipoDocumento } from '../../_lib/tipos'
import { TituloSecao } from './titulo-secao'

// Assinatura (E9): textos dos documentos e o que falta configurar no servidor (regra 13).

const CAMPOS: [string, string][] = [
  ['nome', 'Nome do cliente'],
  ['cpf', 'CPF'],
  ['endereco', 'Endereço'],
  ['beneficio', 'Benefício'],
  ['honorarios', 'Honorários'],
  ['escritorio', 'Escritório'],
  ['cidade', 'Cidade'],
  ['data', 'Data por extenso'],
]

interface Resposta {
  data: ModeloAssinatura[]
  config: { chave: boolean; email: boolean; whatsapp: boolean; dominio: boolean }
}

export function SecaoAssinatura() {
  const qc = useQueryClient()
  const eu = useEu()
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const q = useQuery({
    queryKey: [...chaves.assinaturas, 'modelos'],
    queryFn: () => api<Resposta>('/assinaturas/modelos'),
  })
  const [tipo, setTipo] = useState<TipoDocumento>('contrato')
  const atual = q.data?.data.find((m) => m.tipo === tipo)
  const [nome, setNome] = useState('')
  const [conteudo, setConteudo] = useState('')
  const [exige, setExige] = useState(false)
  const texto = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!atual) return
    setNome(atual.nome)
    setConteudo(atual.conteudo)
    setExige(atual.exigeEscritorio)
  }, [atual])

  const salvar = useMutation({
    mutationFn: () =>
      api(`/assinaturas/modelos/${tipo}`, {
        method: 'PUT',
        body: { nome, conteudo, exigeEscritorio: exige },
      }),
    onSuccess: () => {
      toast.success('Modelo salvo. Os próximos envios usam este texto.')
      qc.invalidateQueries({ queryKey: chaves.assinaturas })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const inserir = (campo: string) => {
    const el = texto.current
    const marca = `{${campo}}`
    if (!el) return setConteudo((c) => c + marca)
    const a = el.selectionStart
    const b = el.selectionEnd
    const novo = conteudo.slice(0, a) + marca + conteudo.slice(b)
    setConteudo(novo)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + marca.length, a + marca.length)
    })
  }

  const cfg = q.data?.config
  const mudou =
    atual && (nome !== atual.nome || conteudo !== atual.conteudo || exige !== atual.exigeEscritorio)

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Assinatura"
        sub="Textos do contrato, da procuração e da declaração que vão para o cliente assinar pelo celular. Assinatura eletrônica avançada, grátis, sem conta em outro serviço."
      />
      {cfg && (
        <div className="glass flex flex-col gap-2 rounded-[24px] p-5">
          <h3 className="text-[15px] font-semibold">No servidor</h3>
          {(
            [
              [
                cfg.chave,
                'Chave dos dados sensíveis',
                'Cifra PDFs e selfies. O setup.ps1 cria sozinho (README do servidor, passo 4).',
              ],
              [cfg.whatsapp, 'WhatsApp da Deyzi', 'Manda o link e o código pelo WhatsApp.'],
              [cfg.email, 'E-mail (Resend)', 'Código por e-mail como reserva (README, passo 10).'],
              [
                cfg.dominio,
                'Endereço público',
                'DOMINIO_CRM no .env: o link vai com o endereço do escritório.',
              ],
            ] as const
          ).map(([ok, titulo, sub]) => (
            <div
              key={titulo}
              className="flex items-start gap-2.5 border-t border-border pt-2 first-of-type:border-t-0"
            >
              <span
                className={cn(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                  ok ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FFEDD5] text-[#C2410C]',
                )}
              >
                {ok ? (
                  <Check className="size-3" strokeWidth={3} />
                ) : (
                  <TriangleAlert className="size-3" />
                )}
              </span>
              <div>
                <div className="text-sm font-medium">
                  {titulo} {ok ? '' : <Chip tom="alerta">falta configurar</Chip>}
                </div>
                <div className="text-xs text-muted-foreground">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="glass flex flex-col gap-3 rounded-[24px] p-5">
        <div role="tablist" aria-label="Documento" className="flex flex-wrap gap-1.5">
          {(q.data?.data ?? []).map((m) => (
            <button
              key={m.tipo}
              type="button"
              role="tab"
              aria-selected={m.tipo === tipo}
              onClick={() => setTipo(m.tipo)}
              className={cn(
                'h-9 rounded-full px-4 text-sm font-medium',
                m.tipo === tipo
                  ? 'bg-foreground text-background'
                  : 'bg-secondary hover:bg-secondary/70',
              )}
            >
              {m.nome}
            </button>
          ))}
        </div>
        {q.isPending || !atual ? (
          <Carregando linhas={3} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {atual.padrao ? (
                <Chip tom="alerta">Modelo de exemplo: revise antes de usar</Chip>
              ) : (
                <Chip tom="ok">Modelo do escritório · versão {atual.versao}</Chip>
              )}
            </div>
            <Campo rotulo="Nome do documento" htmlFor="as-nome">
              <Texto
                id="as-nome"
                value={nome}
                disabled={!admin}
                onChange={(e) => setNome(e.target.value)}
              />
            </Campo>
            <Campo
              rotulo="Texto"
              htmlFor="as-texto"
              ajuda="Os campos entre chaves são trocados pelos dados da ficha. O que faltar, o sistema pede na hora de enviar."
            >
              <AreaTexto
                id="as-texto"
                ref={texto}
                rows={14}
                value={conteudo}
                disabled={!admin}
                onChange={(e) => setConteudo(e.target.value)}
                className="font-mono text-[13px] leading-relaxed"
              />
            </Campo>
            <div className="flex flex-wrap gap-1.5" aria-label="Inserir campo">
              {CAMPOS.map(([c, r]) => (
                <button
                  key={c}
                  type="button"
                  disabled={!admin}
                  onClick={() => inserir(c)}
                  className="rounded-full border border-border bg-white px-2.5 py-1 text-xs hover:border-foreground/40 disabled:opacity-50"
                  title={r}
                >
                  {`{${c}}`}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 border-t border-border pt-3">
              <div className="flex-1">
                <div className="text-sm font-medium">O escritório também assina</div>
                <div className="text-xs text-muted-foreground">
                  Depois do cliente, alguém do escritório confirma pelo CRM (contrato de
                  honorários).
                </div>
              </div>
              <Interruptor
                rotulo="O escritório também assina"
                ligado={exige}
                desativado={!admin}
                aoMudar={setExige}
              />
            </div>
            {admin ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  className={botaoGrafite}
                  disabled={!mudou || salvar.isPending}
                  onClick={() => salvar.mutate()}
                >
                  {salvar.isPending ? 'Salvando…' : 'Salvar modelo'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Só dono e admin editam os modelos.</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
