import type { MembroFamilia } from '@crmcore/regras'
import { useState } from 'react'
import { OPCOES } from '../mensagens'
import { BOTAO_ENVIAR, BOTAO_RAPIDO } from './Controles'

const ORDEM: MembroFamilia[] = [
  'pai_mae',
  'padrasto_madrasta',
  'irmao_solteiro',
  'conjuge',
  'filho_solteiro',
  'enteado_solteiro',
  'menor_tutelado',
  'outro',
]

/** B1 guiado: contador por tipo de pessoa. A regra de quem conta fica no motor. */
export function SeletorFamilia({ aoEnviar }: { aoEnviar: (f: MembroFamilia[]) => void }) {
  const [qtd, setQtd] = useState<Partial<Record<MembroFamilia, number>>>({})
  const mudar = (m: MembroFamilia, delta: number) =>
    setQtd((q) => ({ ...q, [m]: Math.max(0, Math.min(9, (q[m] ?? 0) + delta)) }))
  const lista = ORDEM.flatMap((m) => Array<MembroFamilia>(qtd[m] ?? 0).fill(m))

  return (
    <div className="flex flex-col gap-2">
      <ul className="max-h-56 divide-y divide-slate-200 overflow-y-auto rounded-2xl border border-slate-200 bg-white">
        {ORDEM.map((m) => (
          <li key={m} className="flex items-center gap-2 px-3 py-1.5">
            <span className="flex-1 text-sm">{OPCOES.familia[m]}</span>
            <button
              type="button"
              className="size-8 rounded-full border border-slate-300 text-lg leading-none disabled:opacity-30"
              aria-label={`Menos: ${OPCOES.familia[m]}`}
              disabled={!qtd[m]}
              onClick={() => mudar(m, -1)}
            >
              −
            </button>
            <span className="w-5 text-center tabular-nums" aria-live="polite">
              {qtd[m] ?? 0}
            </span>
            <button
              type="button"
              className="size-8 rounded-full border border-indigo-300 text-lg leading-none text-indigo-700"
              aria-label={`Mais: ${OPCOES.familia[m]}`}
              onClick={() => mudar(m, 1)}
            >
              +
            </button>
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        {lista.length === 0 ? (
          <button type="button" className={BOTAO_RAPIDO} onClick={() => aoEnviar([])}>
            {OPCOES.familiaNinguem}
          </button>
        ) : (
          <button type="button" className={BOTAO_ENVIAR} onClick={() => aoEnviar(lista)}>
            {OPCOES.confirmar}
          </button>
        )}
      </div>
    </div>
  )
}
