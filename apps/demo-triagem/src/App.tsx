import { useEffect, useMemo, useReducer, useRef } from 'react'
import { Balao } from './componentes/Balao'
import { BotoesRapidos, CampoTexto } from './componentes/Controles'
import { EntradaParaBpc, EntradaParaMaternidade } from './componentes/Entradas'
import { Painel } from './componentes/Painel'
import { CONFIG } from './config'
import { montarMensagens } from './conversa'
import { ESTADO_INICIAL, ler, reduzir, type Estado, type Leitura } from './estado'
import { AVISO_TOPO, BOTOES, INICIO, STATUS_TEXTO } from './mensagens'
import type { Fluxo } from './palavras-chave'

export function App() {
  const [estado, despachar] = useReducer(reduzir, ESTADO_INICIAL)
  const leitura = useMemo(() => (estado.tela === 'conversa' ? ler(estado, CONFIG) : null), [estado])
  const mensagens = useMemo(() => montarMensagens(estado, leitura), [estado, leitura])

  const fimDaLista = useRef<HTMLDivElement>(null)
  useEffect(() => {
    fimDaLista.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [mensagens.length])

  const podeVoltar =
    estado.tela === 'conversa' || (estado.tela === 'inicio' && estado.naoEntendidas.length > 0)

  return (
    <div className="flex min-h-dvh flex-col">
      <div
        role="alert"
        className="sticky top-0 z-20 bg-amber-400 px-3 py-2 text-center text-xs font-semibold sm:text-sm text-amber-950 shadow"
      >
        {AVISO_TOPO}
      </div>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-0 sm:p-4 lg:flex-row lg:items-start">
        <section
          aria-label="Simulação da conversa"
          className="flex h-[calc(100dvh-2.5rem)] w-full flex-col overflow-hidden bg-slate-100 sm:h-[44rem] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-300 lg:sticky lg:top-14 lg:w-[26rem] lg:shrink-0"
        >
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-4 py-3">
            <div
              aria-hidden
              className="grid size-9 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700"
            >
              AT
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">Atendimento</p>
              <p className="truncate text-xs text-slate-500">{STATUS_TEXTO}</p>
            </div>
            <div className="flex gap-2 max-[29rem]:w-full max-[29rem]:justify-end">
              <button
                type="button"
                className="rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
                disabled={!podeVoltar}
                onClick={() => despachar({ tipo: 'voltar' })}
              >
                {BOTOES.voltar}
              </button>
              <button
                type="button"
                className="rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
                onClick={() => despachar({ tipo: 'recomecar' })}
              >
                {BOTOES.recomecar}
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-3 py-4" aria-live="polite">
            <div className="flex flex-col gap-2">
              {mensagens.map((m) => (
                <Balao key={m.id} autor={m.autor} texto={m.texto} />
              ))}
            </div>
            <div ref={fimDaLista} />
          </div>

          <footer className="border-t border-slate-200 bg-slate-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <AreaDeResposta estado={estado} leitura={leitura} despachar={despachar} />
          </footer>
        </section>

        <div className="w-full px-3 pb-6 sm:px-0 lg:flex-1">
          <Painel leitura={leitura} />
        </div>
      </main>
    </div>
  )
}

function AreaDeResposta({
  estado,
  leitura,
  despachar,
}: {
  estado: Estado
  leitura: Leitura | null
  despachar: React.Dispatch<Parameters<typeof reduzir>[1]>
}) {
  if (estado.tela === 'inicio' || leitura === null) {
    return (
      <div className="flex flex-col gap-2">
        <BotoesRapidos
          opcoes={(['maternidade', 'bpc'] as Fluxo[]).map((fluxo) => ({
            rotulo: INICIO.fluxo[fluxo],
            aoEscolher: () => despachar({ tipo: 'escolherFluxo', fluxo }),
          }))}
        />
        <CampoTexto
          placeholder={INICIO.placeholder}
          aoEnviar={(texto) => despachar({ tipo: 'mensagemLivre', texto })}
        />
      </div>
    )
  }

  if (leitura.resultado.tipo !== 'pergunta') {
    return (
      <BotoesRapidos
        opcoes={[{ rotulo: BOTOES.recomecar, aoEscolher: () => despachar({ tipo: 'recomecar' }) }]}
      />
    )
  }

  // key: remonta o controle a cada pergunta, para não herdar o valor digitado antes.
  const chave = `${leitura.fluxo}-${leitura.turnos.length}`
  return leitura.fluxo === 'maternidade' && leitura.resultado.tipo === 'pergunta' ? (
    <EntradaParaMaternidade
      key={chave}
      campo={leitura.resultado.campo}
      hoje={CONFIG.hoje}
      responder={(entrada) => despachar({ tipo: 'responderMaternidade', entrada })}
      naoSabeDataParto={() => despachar({ tipo: 'naoSabeDataParto' })}
    />
  ) : leitura.fluxo === 'bpc' && leitura.resultado.tipo === 'pergunta' ? (
    <EntradaParaBpc
      key={chave}
      campo={leitura.resultado.campo}
      responder={(entrada) => despachar({ tipo: 'responderBpc', entrada })}
    />
  ) : null
}
