import type { ParcelaRenda, RendaPorPartes } from '@crmcore/regras'
import { useState } from 'react'
import { formatarReais } from '../dinheiro'
import { OPCOES } from '../mensagens'
import { BOTAO_ENVIAR, BotoesRapidos, CampoValor } from './Controles'

const ORIGENS = Object.keys(OPCOES.origem) as ParcelaRenda['origem'][]

/** B2a: junta as partes da renda. A soma e a decisão ficam no motor. */
export function PartesRenda({ aoEnviar }: { aoEnviar: (r: RendaPorPartes) => void }) {
  const [parcelas, setParcelas] = useState<ParcelaRenda[]>([])
  const [origem, setOrigem] = useState<ParcelaRenda['origem']>('trabalho')

  return (
    <div className="flex flex-col gap-2">
      {parcelas.length > 0 && (
        <ul className="rounded-2xl border border-slate-200 bg-white px-3 py-1 text-sm">
          {parcelas.map((p, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-1">
              <span>
                {OPCOES.origem[p.origem]}: {formatarReais(p.valor)}
              </span>
              <button
                type="button"
                className="text-slate-500 underline"
                onClick={() => setParcelas((ps) => ps.filter((_, j) => j !== i))}
              >
                tirar
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="De onde vem o dinheiro">
        {ORIGENS.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={origem === o}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              origem === o
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
            onClick={() => setOrigem(o)}
          >
            {OPCOES.origem[o]}
          </button>
        ))}
      </div>
      <CampoValor
        rotulo={`Valor por mês: ${OPCOES.origem[origem]}`}
        textoBotao={OPCOES.adicionarParte}
        aoEnviar={(valor) => setParcelas((ps) => [...ps, { origem, valor }])}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {parcelas.length > 0 ? (
          <button
            type="button"
            className={BOTAO_ENVIAR}
            onClick={() => aoEnviar({ tipo: 'estimada', parcelas })}
          >
            {OPCOES.somarPartes}
          </button>
        ) : (
          <BotoesRapidos
            opcoes={[
              {
                rotulo: OPCOES.ninguemTemRenda,
                aoEscolher: () => aoEnviar({ tipo: 'estimada', parcelas: [] }),
              },
            ]}
          />
        )}
        <BotoesRapidos
          opcoes={[
            {
              rotulo: OPCOES.naoConsigoEstimar,
              aoEscolher: () => aoEnviar({ tipo: 'nao_estimou' }),
            },
          ]}
        />
      </div>
    </div>
  )
}
