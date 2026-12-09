import { conversar } from '@crmcore/juridico'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Balao, Digitando } from './componentes/Balao'
import { Painel } from './componentes/Painel'
import { CONFIG } from './config'
import { estadoInicial, horaAgora, reduzir } from './estado'
import { AVISO_TOPO, FIM_DA_SIMULACAO, STATUS_TEXTO, TELA } from './mensagens'
import { useRevelacao } from './revelacao'

/** Iniciais do escritório para o avatar ("ColaresJur" → "CJ"). */
const iniciais = (CONFIG.nomeEscritorio.match(/\p{Lu}/gu)?.join('') || CONFIG.nomeEscritorio)
  .slice(0, 2)
  .toUpperCase()

export function App() {
  const [estado, despachar] = useReducer(reduzir, undefined, () => estadoInicial(horaAgora()))
  const conversa = useMemo(
    () => conversar(estado.digitadas, CONFIG, estado.horaInicio, FIM_DA_SIMULACAO),
    [estado],
  )
  const { visiveis, digitando } = useRevelacao(conversa.baloes)
  const [painelAberto, setPainelAberto] = useState(false)
  const fecharPainel = useCallback(() => setPainelAberto(false), [])

  const fim = useRef<HTMLDivElement>(null)
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' })
  }, [visiveis.length, digitando])

  return (
    <div className="flex h-dvh flex-col bg-slate-300">
      <div className="z-20 flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-400 px-3 py-1.5 text-center text-xs font-semibold text-amber-950 shadow sm:text-sm">
        <span role="note">{AVISO_TOPO}</span>
        <button
          type="button"
          className="rounded-full bg-amber-950 px-3 py-1 text-xs font-semibold text-amber-50 hover:bg-amber-900"
          aria-haspopup="dialog"
          aria-expanded={painelAberto}
          onClick={() => setPainelAberto(true)}
        >
          {TELA.verPainel}
        </button>
      </div>

      <main className="flex min-h-0 flex-1 justify-center sm:p-4">
        <section
          aria-label="Simulação da conversa"
          className="flex min-h-0 w-full max-w-[420px] flex-col overflow-hidden bg-[#efeae2] sm:max-h-[860px] sm:rounded-[2rem] sm:shadow-2xl sm:ring-8 sm:ring-slate-800"
        >
          <Cabecalho
            digitando={digitando}
            podeVoltar={estado.digitadas.length > 0}
            voltar={() => despachar({ tipo: 'voltar' })}
            recomecar={() => despachar({ tipo: 'recomecar', hora: horaAgora() })}
          />

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-live="polite">
            <p className="mx-auto mb-1 w-fit rounded-md bg-white/80 px-2 py-0.5 text-[11px] text-[#54656f] uppercase shadow-sm">
              Hoje
            </p>
            {visiveis.map((b, i) => (
              <Balao key={b.id} balao={b} inicioDeGrupo={visiveis[i - 1]?.autor !== b.autor} />
            ))}
            {digitando && <Digitando rotulo={TELA.digitando} />}
            <div ref={fim} className="h-1" />
          </div>

          <CaixaDeTexto
            enviar={(texto) => despachar({ tipo: 'enviar', texto, hora: horaAgora() })}
          />
        </section>
      </main>

      <Painel conversa={conversa} aberto={painelAberto} fechar={fecharPainel} />
    </div>
  )
}

function Cabecalho({
  digitando,
  podeVoltar,
  voltar,
  recomecar,
}: {
  digitando: boolean
  podeVoltar: boolean
  voltar: () => void
  recomecar: () => void
}) {
  const [menu, setMenu] = useState(false)
  const escolher = (f: () => void) => () => {
    setMenu(false)
    f()
  }
  return (
    <header className="relative flex shrink-0 items-center gap-3 bg-[#0b6e5f] px-3 py-2 text-white">
      <div
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-white/90 text-sm font-bold text-[#0b6e5f]"
      >
        {iniciais}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{CONFIG.nomeEscritorio}</p>
        <p className="truncate text-xs text-white/80">
          {digitando ? TELA.digitando : `${TELA.online} · ${STATUS_TEXTO}`}
        </p>
      </div>
      <button
        type="button"
        aria-label={TELA.menu}
        aria-haspopup="menu"
        aria-expanded={menu}
        className="grid size-9 place-items-center rounded-full text-xl hover:bg-white/10"
        onClick={() => setMenu((m) => !m)}
      >
        ⋮
      </button>
      {menu && (
        <>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setMenu(false)}
          />
          <ul
            role="menu"
            className="absolute top-12 right-2 z-20 w-56 overflow-hidden rounded-md bg-white py-1 text-sm text-[#111b21] shadow-xl"
          >
            <li role="none">
              <button
                type="button"
                role="menuitem"
                disabled={!podeVoltar}
                className="w-full px-4 py-2.5 text-left hover:bg-slate-100 disabled:text-slate-400"
                onClick={escolher(voltar)}
              >
                {TELA.voltar}
              </button>
            </li>
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="w-full px-4 py-2.5 text-left hover:bg-slate-100"
                onClick={escolher(recomecar)}
              >
                {TELA.recomecar}
              </button>
            </li>
          </ul>
        </>
      )}
    </header>
  )
}

function CaixaDeTexto({ enviar }: { enviar: (texto: string) => void }) {
  const [texto, setTexto] = useState('')
  const vazio = !texto.trim()
  return (
    <form
      className="flex shrink-0 items-center gap-2 bg-[#f0f2f5] px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      onSubmit={(e) => {
        e.preventDefault()
        if (vazio) return
        enviar(texto)
        setTexto('')
      }}
    >
      <input
        className="min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-base text-[#111b21] outline-none placeholder:text-[#667781] focus:ring-2 focus:ring-[#0b6e5f]/40"
        value={texto}
        placeholder={TELA.placeholder}
        aria-label={TELA.placeholder}
        autoComplete="off"
        enterKeyHint="send"
        onChange={(e) => setTexto(e.target.value)}
      />
      <button
        type="submit"
        aria-label={TELA.enviar}
        disabled={vazio}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0b6e5f] text-white transition hover:bg-[#095c4f] disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.1 15 12 3.4 13.9z" />
        </svg>
      </button>
    </form>
  )
}
