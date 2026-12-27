'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, FileText, Link2, MessageCircle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  Gratis,
  Interruptor,
  Opcional,
  RotuloSecao,
  botaoContorno,
  botaoGrafite,
  Chip,
} from '@/components/assinatura/pecas'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves } from '../../_lib/consultas'
import type {
  ModeloAssinatura,
  OpcoesAssinatura,
  PreviaAssinatura,
  TipoDocumento,
} from '../../_lib/tipos'
import { estiloCampo } from '../campos'

// Janela "Enviar para assinatura" (prancha "Assinatura · escritório", cartão da esquerda).

const DESCRICAO: Record<TipoDocumento, string> = {
  contrato: 'As duas partes assinam',
  procuracao: 'Só o cliente assina',
  declaracao: 'Só o cliente assina',
}

const PADRAO: OpcoesAssinatura = {
  whatsapp: true,
  email: true,
  selfie: true,
  localizacao: true,
  govbr: false,
}

export interface AtendimentoParaAssinar {
  id: string
  beneficio: string | null
}

export function EnviarAssinatura({
  cliente,
  atendimentos,
  aberto,
  aoFechar,
  aoEnviar,
}: {
  cliente: { id: string; nome: string }
  atendimentos: AtendimentoParaAssinar[]
  aberto: boolean
  aoFechar: () => void
  aoEnviar: (id: string) => void
}) {
  const qc = useQueryClient()
  const [negocioId, setNegocioId] = useState(atendimentos[0]?.id ?? '')
  const [tipo, setTipo] = useState<TipoDocumento>('contrato')
  const [campos, setCampos] = useState<Record<string, string>>({})
  const [opcoes, setOpcoes] = useState<OpcoesAssinatura>(PADRAO)
  const [verPrevia, setVerPrevia] = useState(false)

  useEffect(() => {
    if (aberto && !negocioId && atendimentos[0]) setNegocioId(atendimentos[0].id)
  }, [aberto, atendimentos, negocioId])

  const modelos = useQuery({
    queryKey: [...chaves.assinaturas, 'modelos'],
    queryFn: () => api<{ data: ModeloAssinatura[] }>('/assinaturas/modelos'),
    enabled: aberto,
  })
  const previa = useQuery({
    queryKey: [...chaves.assinaturas, 'previa', negocioId, tipo],
    queryFn: () => api<PreviaAssinatura>('/assinaturas/previa', { query: { negocioId, tipo } }),
    enabled: aberto && !!negocioId,
  })
  const p = previa.data
  const semWhatsapp = !!p && !p.contato.whatsapp
  const semEmail = !!p && (!p.contato.email || !p.emailConfigurado)

  const enviar = useMutation({
    mutationFn: (mandar: boolean) =>
      api<{ id: string; link: string; enviadoPor: string | null; erroEnvio: string | null }>(
        '/assinaturas/envelopes',
        {
          body: {
            negocioId,
            tipo,
            campos: Object.fromEntries(Object.entries(campos).filter(([, v]) => v.trim())),
            opcoes: {
              ...opcoes,
              whatsapp: opcoes.whatsapp && !semWhatsapp,
              email: opcoes.email && !semEmail,
              govbr: false,
            },
            enviar: mandar,
          },
        },
      ),
    onSuccess: async (r, mandar) => {
      qc.invalidateQueries({ queryKey: chaves.assinaturas })
      if (!mandar || r.erroEnvio) {
        await navigator.clipboard?.writeText(r.link).catch(() => {})
        toast.success(r.erroEnvio ?? 'Link copiado. Mande para o cliente.')
      } else toast.success('Enviado pela Deyzi no WhatsApp do cliente.')
      setCampos({})
      aoEnviar(r.id)
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const digitaveis = p?.faltando.filter((f) => f.digitavel) ?? []
  const faltaDigitar = digitaveis.some((f) => !campos[f.campo]?.trim())
  const atual = atendimentos.find((a) => a.id === negocioId)
  const lista = modelos.data?.data ?? []

  const linha = (
    chave: keyof OpcoesAssinatura,
    titulo: string,
    sub: string,
    selo: React.ReactNode,
    extra?: { desativado?: boolean; sub?: string },
  ) => (
    <div className="flex items-center gap-3 border-t border-[#EFEEF3] py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {titulo} {selo}
        </div>
        <div className="mt-0.5 text-xs text-[#6B6A75]">{extra?.sub ?? sub}</div>
      </div>
      <Interruptor
        rotulo={titulo}
        ligado={opcoes[chave] && !extra?.desativado}
        desativado={extra?.desativado}
        aoMudar={(v) => setOpcoes((o) => ({ ...o, [chave]: v }))}
      />
    </div>
  )

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(x) => x.preventDefault()}
        className="max-h-[92vh] gap-0 overflow-y-auto rounded-[24px] border-[#E7E6EC] bg-white p-[22px] shadow-[0_30px_70px_-30px_rgba(18,18,22,.35)] sm:max-w-[560px]"
      >
        <div className="mb-[18px] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle className="font-display text-[22px] leading-tight font-semibold">
              Enviar para assinatura
            </DialogTitle>
            <DialogDescription asChild>
              <div className="mt-1 text-[13px] text-[#6B6A75]">
                {cliente.nome}
                {atendimentos.length > 1 ? (
                  <>
                    {' · '}
                    <select
                      aria-label="Atendimento"
                      value={negocioId}
                      onChange={(e) => setNegocioId(e.target.value)}
                      className="rounded-md bg-transparent font-medium text-[#3F3E47] outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      {atendimentos.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.beneficio ?? 'Atendimento sem benefício'}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  atual?.beneficio && ` · ${atual.beneficio}`
                )}
              </div>
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="rounded-full p-1 text-[#6B6A75] hover:bg-[#F4F3F7]"
          >
            <X className="size-5" />
          </button>
        </div>

        {!atendimentos.length ? (
          <p className="rounded-[16px] bg-[#F7F6FA] p-4 text-sm text-[#55545E]">
            Crie um atendimento para este cliente antes de mandar documentos.
          </p>
        ) : (
          <>
            <RotuloSecao>1. Documento</RotuloSecao>
            <div role="radiogroup" aria-label="Documento" className="mb-5 flex flex-col gap-2">
              {lista.map((m) => {
                const sel = m.tipo === tipo
                return (
                  <button
                    key={m.tipo}
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    onClick={() => setTipo(m.tipo)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-[16px] px-3.5 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      sel
                        ? 'border-2 border-primary bg-accent px-[13px] py-[11px]'
                        : 'border border-[#E7E6EC] bg-white hover:border-[#B9B8C4]',
                    )}
                  >
                    <FileText
                      className={cn(
                        'size-[18px]',
                        sel ? 'text-accent-foreground' : 'text-[#6B6A75]',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{m.nome}</div>
                      <div className="text-xs text-[#6B6A75]">
                        {m.padrao
                          ? 'Modelo de exemplo'
                          : `Modelo do escritório · versão ${m.versao}`}
                        {' · '}
                        {DESCRICAO[m.tipo]}
                      </div>
                    </div>
                    {sel && <Check className="size-4 text-accent-foreground" />}
                  </button>
                )
              })}
            </div>

            <div className="-mt-2.5 mb-3 text-xs text-[#6B6A75]">
              {p?.preenchidos.length
                ? `Campos preenchidos da ficha: ${p.preenchidos
                    .map((c) => ({ nome: 'nome', cpf: 'CPF', beneficio: 'benefício' })[c] ?? c)
                    .join(', ')}. `
                : 'Carregando os dados da ficha… '}
              <button
                type="button"
                onClick={() => setVerPrevia((v) => !v)}
                className="font-medium text-accent-foreground hover:underline"
              >
                {verPrevia ? 'Esconder prévia' : 'Ver prévia'}
              </button>
            </div>
            {verPrevia && p && (
              <pre className="mb-3 max-h-56 overflow-y-auto rounded-[14px] border border-[#E7E6EC] bg-[#F7F6FA] p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#3F3E47]">
                {p.texto}
              </pre>
            )}
            {digitaveis.length > 0 && (
              <div className="mb-5 grid grid-cols-1 gap-2 rounded-[16px] bg-[#FFF7ED] p-3 sm:grid-cols-2">
                <div className="text-xs font-medium text-[#C2410C] sm:col-span-2">
                  Faltam na ficha: {digitaveis.map((f) => f.rotulo).join(', ')}
                </div>
                {digitaveis.map((f) => (
                  <input
                    key={f.campo}
                    aria-label={f.rotulo}
                    placeholder={
                      f.campo === 'honorarios'
                        ? 'Honorários (como combinado)'
                        : f.campo === 'cpf'
                          ? 'CPF'
                          : f.rotulo
                    }
                    inputMode={f.campo === 'cpf' ? 'numeric' : undefined}
                    value={campos[f.campo] ?? ''}
                    onChange={(e) => setCampos((c) => ({ ...c, [f.campo]: e.target.value }))}
                    className={cn(estiloCampo, 'bg-white')}
                  />
                ))}
              </div>
            )}
            {digitaveis.length === 0 && <div className="mb-5" />}

            <RotuloSecao>2. Como o cliente prova quem é</RotuloSecao>
            <div>
              {linha(
                'whatsapp',
                'Código no WhatsApp',
                'Pela Deyzi, na conversa já aberta',
                <Gratis />,
                semWhatsapp
                  ? { desativado: true, sub: 'Cliente sem WhatsApp na ficha' }
                  : undefined,
              )}
              {linha(
                'email',
                'Código por e-mail',
                'Se o WhatsApp não chegar',
                <Gratis />,
                semEmail
                  ? {
                      desativado: true,
                      sub: !p?.contato.email
                        ? 'Cliente sem e-mail na ficha'
                        : 'E-mail do servidor não configurado (README, passo 10)',
                    }
                  : undefined,
              )}
              {linha('selfie', 'Selfie', 'Foto na hora, guardada cifrada', <Gratis />)}
              {linha(
                'localizacao',
                'Localização',
                'Pedida no celular; se negar, assina mesmo assim',
                <Gratis />,
              )}
              {linha(
                'govbr',
                'Permitir assinar pelo gov.br',
                'Cliente baixa, assina no app gov.br e devolve o PDF',
                <>
                  <Opcional />
                  <Chip>em breve</Chip>
                </>,
                { desativado: true },
              )}
            </div>
            <div className="mt-[18px] flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                className={botaoContorno}
                disabled={enviar.isPending || faltaDigitar || !p}
                onClick={() => enviar.mutate(false)}
              >
                <Link2 /> Copiar link
              </button>
              <button
                type="button"
                className={botaoGrafite}
                disabled={enviar.isPending || faltaDigitar || !p || semWhatsapp}
                onClick={() => enviar.mutate(true)}
              >
                <MessageCircle /> {enviar.isPending ? 'Enviando…' : 'Enviar pela Deyzi'}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
