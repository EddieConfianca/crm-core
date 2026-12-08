'use client'

import { useFunis } from '../_lib/consultas'
import { Campo, Selecao, Texto } from './campos'

export interface ValorFunil {
  pipelineId: string
  etapaId: string
  valor: string
}

/** Funil, etapa (abertas) e valor estimado para abrir um atendimento. */
export function EscolhaFunil({
  valor,
  aoMudar,
  prefixo,
}: {
  valor: ValorFunil
  aoMudar: (v: ValorFunil) => void
  prefixo: string
}) {
  const funis = useFunis()
  const lista = funis.data ?? []
  const funil = lista.find((f) => f.id === valor.pipelineId) ?? lista.find((f) => f.padrao)
  const etapas = (funil?.etapas ?? []).filter((e) => e.tipo === 'aberta')

  return (
    <>
      <Campo rotulo="Funil" htmlFor={`${prefixo}-funil`}>
        <Selecao
          id={`${prefixo}-funil`}
          value={funil?.id ?? ''}
          onChange={(e) => {
            const f = lista.find((x) => x.id === e.target.value)
            const primeira = f?.etapas?.find((x) => x.tipo === 'aberta')
            aoMudar({ ...valor, pipelineId: e.target.value, etapaId: primeira?.id ?? '' })
          }}
        >
          {lista.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
              {f.padrao ? ' (padrão)' : ''}
            </option>
          ))}
        </Selecao>
      </Campo>
      <Campo rotulo="Etapa" htmlFor={`${prefixo}-etapa`}>
        <Selecao
          id={`${prefixo}-etapa`}
          value={valor.etapaId || etapas[0]?.id || ''}
          onChange={(e) =>
            aoMudar({ ...valor, pipelineId: funil?.id ?? '', etapaId: e.target.value })
          }
        >
          {etapas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome}
            </option>
          ))}
        </Selecao>
      </Campo>
      <Campo rotulo="Valor estimado" htmlFor={`${prefixo}-valor`}>
        <Texto
          id={`${prefixo}-valor`}
          inputMode="decimal"
          placeholder="R$ 0,00"
          value={valor.valor}
          onChange={(e) => aoMudar({ ...valor, valor: e.target.value })}
        />
      </Campo>
    </>
  )
}

/** "1.234,56" ou "1234.56" → número; vazio → null; inválido → undefined. */
export function lerValor(texto: string): number | null | undefined {
  const t = texto.replace(/[R$\s]/g, '')
  if (!t) return null
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number(normal)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Etapa escolhida, ou a primeira aberta do funil (padrão). */
export function etapaEscolhida(
  v: ValorFunil,
  funis: { id: string; padrao: boolean; etapas?: { id: string; tipo: string }[] }[] | undefined,
): { pipelineId?: string; etapaId?: string } {
  const f = funis?.find((x) => x.id === v.pipelineId) ?? funis?.find((x) => x.padrao)
  const etapaId = v.etapaId || f?.etapas?.find((e) => e.tipo === 'aberta')?.id
  return { pipelineId: f?.id, etapaId }
}
