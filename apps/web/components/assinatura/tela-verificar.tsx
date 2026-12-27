'use client'

import { AlertTriangle, ShieldCheck, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { tema, variaveisDoTema } from '@/lib/tema'
import { cn } from '@/lib/utils'
import { botaoGrafite } from './pecas'

// Página pública /verificar (prancha "Assinatura · certificado e verificação", à direita).

interface Marca {
  nome: string
  sigla: string
  cor: string
  logo: string | null
}

interface Resultado {
  encontrado: boolean
  integro: boolean | null
  codigo: string | null
  documento: string | null
  escritorio: string | null
  assinaturas: { quem: string; em: string }[]
  cadeiaIntegra: boolean | null
}

const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(iso))
    .replace(',', '')

export function TelaVerificar({ codigoInicial }: { codigoInicial: string }) {
  const [marca, setMarca] = useState<Marca | null>(null)
  const [codigo, setCodigo] = useState(codigoInicial)
  const [arrastando, setArrastando] = useState(false)
  const [r, setR] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/publico/verificar')
      .then((x) => x.json())
      .then(setMarca)
      .catch(() => {})
  }, [])

  const enviar = async (corpo: { codigo: string } | File) => {
    setOcupado(true)
    setErro(null)
    try {
      const res = await fetch('/api/publico/verificar', {
        method: 'POST',
        headers: { 'content-type': corpo instanceof File ? 'application/pdf' : 'application/json' },
        body: corpo instanceof File ? corpo : JSON.stringify(corpo),
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j?.error?.message ?? 'Não deu para verificar.')
      setR(j)
    } catch (x) {
      setErro((x as Error).message)
      setR(null)
    } finally {
      setOcupado(false)
    }
  }

  useEffect(() => {
    if (codigoInicial) void enviar({ codigo: codigoInicial })
  }, [codigoInicial])

  const css = `:root{${Object.entries(variaveisDoTema(tema(marca?.cor)))
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`

  return (
    <div className="flex min-h-dvh justify-center bg-[#EEEEF2] p-4 sm:items-center sm:p-8">
      <style>{css}</style>
      <main className="flex w-full max-w-[720px] flex-col gap-4 rounded-[24px] border border-[#E7E6EC] bg-white p-6 sm:p-7">
        <div className="flex items-center gap-2.5">
          {marca?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={marca.logo} alt="" className="size-[30px] rounded-[10px] object-cover" />
          ) : (
            <span className="gradiente-marca flex size-[30px] items-center justify-center rounded-[10px] font-display text-[13px] font-semibold">
              {marca?.sigla ?? ''}
            </span>
          )}
          <span className="text-sm font-semibold">{marca?.nome ?? ''}</span>
        </div>
        <div>
          <h1 className="font-display text-[19px] font-semibold">Verificar documento assinado</h1>
          <p className="mt-1.5 text-[12.5px] text-[#6B6A75]">
            Confira se um documento foi assinado aqui e se não foi alterado. Não mostramos dados
            pessoais.
          </p>
        </div>

        <div
          onDragOver={(x) => {
            x.preventDefault()
            setArrastando(true)
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(x) => {
            x.preventDefault()
            setArrastando(false)
            const f = x.dataTransfer.files[0]
            if (f) void enviar(f)
          }}
          className={cn(
            'flex flex-col items-center gap-2 rounded-[20px] border-2 border-dashed p-[22px] text-center',
            arrastando ? 'border-primary bg-accent' : 'border-[#D9D7E1] bg-[#F7F6FA]',
          )}
        >
          <button
            type="button"
            onClick={() => arquivo.current?.click()}
            className="flex flex-col items-center gap-2 rounded-[12px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Upload className="size-[26px] text-[#6B6A75]" />
            <span className="text-sm font-medium">Arraste o PDF aqui</span>
          </button>
          <span className="text-xs text-[#6B6A75]">ou digite o código do certificado</span>
          <form
            className="mt-1.5 flex w-full gap-2"
            onSubmit={(x) => {
              x.preventDefault()
              void enviar({ codigo })
            }}
          >
            <input
              aria-label="Código do certificado"
              placeholder="CJ-XXXX-XXXX"
              value={codigo}
              onChange={(x) => setCodigo(x.target.value.toUpperCase())}
              className="h-[42px] min-w-0 flex-1 rounded-full border border-[#E7E6EC] bg-white px-4 font-mono text-[13px] outline-none focus:border-primary"
            />
            <button
              type="submit"
              className={botaoGrafite}
              disabled={ocupado || codigo.trim().length < 6}
            >
              {ocupado ? 'Verificando…' : 'Verificar'}
            </button>
          </form>
          <input
            ref={arquivo}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(x) => {
              const f = x.target.files?.[0]
              if (f) void enviar(f)
              x.target.value = ''
            }}
          />
        </div>

        {erro && (
          <p
            role="alert"
            className="rounded-[12px] bg-[#FFF7ED] px-3 py-2 text-[12.5px] text-[#C2410C]"
          >
            {erro}
          </p>
        )}
        {r && (
          <>
            <div className="mt-1 text-xs font-semibold text-[#6B6A75]">Resultado</div>
            <ResultadoCartao r={r} />
          </>
        )}
      </main>
    </div>
  )
}

function ResultadoCartao({ r }: { r: Resultado }) {
  const quem = r.assinaturas.map((a) => `${a.quem} em ${dataHora(a.em)}`).join(' e por ')
  if (r.encontrado && r.integro !== false && r.cadeiaIntegra !== false) {
    const soCodigo = r.integro === null
    return (
      <div
        className="flex gap-3.5 rounded-[20px] border border-[#BBF7D0] bg-[#F0FDF4] p-[18px]"
        role="status"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#DCFCE7] text-[#166534]">
          <ShieldCheck className="size-[22px]" />
        </span>
        <div>
          <div className="text-[15px] font-semibold text-[#166534]">
            {soCodigo ? 'Código válido' : 'Documento íntegro'}
          </div>
          <p className="mt-1 text-[12.5px] leading-normal text-[#3F3E47]">
            {r.documento}
            {quem ? ` · assinado por ${quem}.` : ' · ainda sem todas as assinaturas.'}
            <br />
            {soCodigo
              ? 'Para conferir se o arquivo não foi mexido, envie o PDF acima.'
              : 'O arquivo é idêntico ao registrado.'}
          </p>
        </div>
      </div>
    )
  }
  return (
    <div
      className="flex gap-3.5 rounded-[20px] border border-[#FED7AA] bg-[#FFF7ED] p-[18px]"
      role="status"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#FFEDD5] text-[#C2410C]">
        <AlertTriangle className="size-[22px]" />
      </span>
      <div>
        <div className="text-[15px] font-semibold text-[#C2410C]">
          {!r.encontrado
            ? 'Não achamos este documento'
            : r.cadeiaIntegra === false
              ? 'Evidências com problema'
              : 'Arquivo diferente do assinado'}
        </div>
        <p className="mt-1 text-[12.5px] leading-normal text-[#3F3E47]">
          {!r.encontrado
            ? 'Este código ou PDF não foi assinado por aqui. Confira o código ou peça a cópia ao escritório.'
            : r.cadeiaIntegra === false
              ? 'O registro deste documento não confere. Fale com o escritório.'
              : 'O código existe, mas este PDF foi alterado depois da assinatura. Peça a cópia original ao escritório.'}
        </p>
      </div>
    </div>
  )
}
