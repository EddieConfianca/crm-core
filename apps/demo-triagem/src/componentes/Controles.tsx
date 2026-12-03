import { useState, type ReactNode } from 'react'
import { lerReais } from '../dinheiro'
import { BOTOES, OPCOES } from '../mensagens'

export interface Opcao {
  rotulo: string
  aoEscolher: () => void
}

const BOTAO_RAPIDO =
  'rounded-full border border-indigo-300 bg-white px-4 py-2 text-sm font-medium text-indigo-700 shadow-sm transition hover:bg-indigo-50 active:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40'

const BOTAO_ENVIAR =
  'shrink-0 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40'

const CAMPO =
  'min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200'

export function BotoesRapidos({ opcoes }: { opcoes: Opcao[] }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {opcoes.map((o) => (
        <button key={o.rotulo} type="button" className={BOTAO_RAPIDO} onClick={o.aoEscolher}>
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

export function SimNao({ aoResponder }: { aoResponder: (v: boolean) => void }) {
  return (
    <BotoesRapidos
      opcoes={[
        { rotulo: OPCOES.sim, aoEscolher: () => aoResponder(true) },
        { rotulo: OPCOES.nao, aoEscolher: () => aoResponder(false) },
      ]}
    />
  )
}

function Linha({ children, aoEnviar }: { children: ReactNode; aoEnviar: () => void }) {
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        aoEnviar()
      }}
    >
      {children}
    </form>
  )
}

export function CampoTexto({
  placeholder,
  aoEnviar,
}: {
  placeholder: string
  aoEnviar: (texto: string) => void
}) {
  const [texto, setTexto] = useState('')
  return (
    <Linha
      aoEnviar={() => {
        if (!texto.trim()) return
        aoEnviar(texto)
        setTexto('')
      }}
    >
      <input
        className={CAMPO}
        value={texto}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        onChange={(e) => setTexto(e.target.value)}
      />
      <button type="submit" className={BOTAO_ENVIAR} disabled={!texto.trim()}>
        {BOTOES.enviar}
      </button>
    </Linha>
  )
}

export function CampoData({
  rotulo,
  min,
  max,
  aoEnviar,
  extras = [],
}: {
  rotulo: string
  min?: string
  max?: string
  aoEnviar: (data: string) => void
  extras?: Opcao[]
}) {
  const [data, setData] = useState('')
  const valida = data !== '' && (!min || data >= min) && (!max || data <= max)
  return (
    <div className="flex flex-col gap-2">
      <Linha aoEnviar={() => valida && aoEnviar(data)}>
        <input
          type="date"
          className={CAMPO}
          value={data}
          min={min}
          max={max}
          aria-label={rotulo}
          onChange={(e) => setData(e.target.value)}
        />
        <button type="submit" className={BOTAO_ENVIAR} disabled={!valida}>
          {BOTOES.enviar}
        </button>
      </Linha>
      {extras.length > 0 && <BotoesRapidos opcoes={extras} />}
    </div>
  )
}

/** Valor em reais; devolve centavos. */
export function CampoValor({
  rotulo,
  aoEnviar,
  extras = [],
  textoBotao = BOTOES.enviar,
}: {
  rotulo: string
  aoEnviar: (centavos: number) => void
  extras?: Opcao[]
  textoBotao?: string
}) {
  const [texto, setTexto] = useState('')
  const centavos = lerReais(texto)
  return (
    <div className="flex flex-col gap-2">
      <Linha
        aoEnviar={() => {
          if (centavos === null) return
          aoEnviar(centavos)
          setTexto('')
        }}
      >
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-500">
            R$
          </span>
          <input
            inputMode="decimal"
            className={`${CAMPO} w-full pl-11`}
            value={texto}
            placeholder={OPCOES.valorPlaceholder}
            aria-label={rotulo}
            aria-invalid={texto !== '' && centavos === null}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        <button type="submit" className={BOTAO_ENVIAR} disabled={centavos === null}>
          {textoBotao}
        </button>
      </Linha>
      {extras.length > 0 && <BotoesRapidos opcoes={extras} />}
    </div>
  )
}

export function CampoInteiro({
  rotulo,
  placeholder,
  max,
  aoEnviar,
}: {
  rotulo: string
  placeholder: string
  max: number
  aoEnviar: (n: number) => void
}) {
  const [texto, setTexto] = useState('')
  const n = /^\d{1,2}$/.test(texto) ? Number(texto) : null
  const valido = n !== null && n <= max
  return (
    <Linha aoEnviar={() => valido && aoEnviar(n)}>
      <input
        inputMode="numeric"
        className={CAMPO}
        value={texto}
        placeholder={placeholder}
        aria-label={rotulo}
        onChange={(e) => setTexto(e.target.value.replace(/\D/g, ''))}
      />
      <button type="submit" className={BOTAO_ENVIAR} disabled={!valido}>
        {BOTOES.enviar}
      </button>
    </Linha>
  )
}

export { BOTAO_ENVIAR, BOTAO_RAPIDO, CAMPO }
