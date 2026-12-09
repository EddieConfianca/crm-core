import { VERSAO_REGRAS } from '@crmcore/regras'
import { useEffect, type ReactNode } from 'react'
import type { Conversa } from '@crmcore/juridico'
import { formatarDataBr } from '@crmcore/juridico'
import { PAINEL, TELA } from '../mensagens'

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-slate-500">{rotulo}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  )
}

const codigo = 'rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800'

/** Gaveta com o que o CRM receberia do bot, direto do resultado do motor. */
export function Painel({
  conversa,
  aberto,
  fechar,
}: {
  conversa: Conversa
  aberto: boolean
  fechar: () => void
}) {
  useEffect(() => {
    if (!aberto) return
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [aberto, fechar])

  if (!aberto) return null

  const { leitura, passo } = conversa
  const r = leitura?.resultado
  const desfecho = r?.tipo === 'desfecho' ? r : null
  const vazio = <span className="text-slate-400">{PAINEL.nenhum}</span>

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-end lg:items-stretch">
      <button
        type="button"
        aria-label={TELA.fecharPainel}
        className="absolute inset-0 bg-slate-900/40"
        onClick={fechar}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="painel-titulo"
        className="relative max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl lg:max-h-none lg:w-[28rem] lg:rounded-none"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="painel-titulo" className="text-base font-semibold">
            {PAINEL.titulo}
          </h2>
          <button
            type="button"
            className="rounded-full px-3 py-1 text-sm ring-1 ring-slate-300 hover:bg-slate-50"
            onClick={fechar}
            autoFocus
          >
            {TELA.fecharPainel}
          </button>
        </div>
        <dl className="divide-y divide-slate-100">
          <Linha rotulo={PAINEL.fluxo}>{leitura ? PAINEL.fluxos[leitura.fluxo] : vazio}</Linha>
          <Linha rotulo={PAINEL.passo}>
            {passo ? <code className={codigo}>{passo}</code> : vazio}
          </Linha>
          <Linha rotulo={PAINEL.desfecho}>
            {desfecho ? (
              <code className={codigo}>{desfecho.desfecho}</code>
            ) : r?.tipo === 'erro' ? (
              <span className="text-red-700">{r.mensagem}</span>
            ) : leitura ? (
              <span className="text-slate-500">{PAINEL.emAndamento}</span>
            ) : (
              vazio
            )}
          </Linha>
          <Linha rotulo={PAINEL.motivo}>
            {desfecho ? <code className={codigo}>{desfecho.motivo}</code> : vazio}
          </Linha>
          <Linha rotulo={PAINEL.tags}>
            {desfecho && desfecho.tags.length > 0 ? (
              <span className="flex flex-wrap gap-1">
                {desfecho.tags.map((t) => (
                  <code key={t} className={`${codigo} bg-emerald-50 text-emerald-900`}>
                    {t}
                  </code>
                ))}
              </span>
            ) : (
              vazio
            )}
          </Linha>
          <Linha rotulo={PAINEL.retorno}>
            {desfecho?.retornoEmDias !== undefined ? (
              <code className={codigo}>{desfecho.retornoEmDias}</code>
            ) : (
              vazio
            )}
          </Linha>
          {desfecho?.periodoDeGraca && (
            <Linha rotulo={PAINEL.periodoDeGraca}>
              {desfecho.periodoDeGraca.meses} meses; perde a qualidade em{' '}
              {formatarDataBr(desfecho.periodoDeGraca.dataPerda)}
            </Linha>
          )}
        </dl>

        <h3 className="mt-3 mb-1 text-sm text-slate-500">{PAINEL.respostas}</h3>
        {leitura && Object.keys(leitura.respostas).length > 0 ? (
          <pre className="overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
            {JSON.stringify(leitura.respostas, null, 2)}
          </pre>
        ) : (
          <p className="text-sm text-slate-400">{PAINEL.semRespostas}</p>
        )}

        {conversa.anotacoes.length > 0 && (
          <>
            <h3 className="mt-3 mb-1 text-sm text-slate-500">{PAINEL.anotacoes}</h3>
            <ul className="space-y-1 text-sm">
              {conversa.anotacoes.map((a, i) => (
                <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                  <code className={codigo}>{a.passo}</code> {a.pergunta}
                  <span className="mt-0.5 block font-medium">“{a.texto}”</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-3 text-xs text-slate-500">
          {PAINEL.versaoRegras}: <code>{VERSAO_REGRAS}</code>. {PAINEL.nadaSalvo}
        </p>
      </section>
    </div>
  )
}
