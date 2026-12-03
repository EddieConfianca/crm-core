import { VERSAO_REGRAS } from '@crmcore/regras'
import { formatarDataBr } from '../dinheiro'
import type { Leitura } from '../estado'
import { INICIO, PAINEL } from '../mensagens'

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-slate-500">{rotulo}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  )
}

const codigo = 'rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800'

/** O que o CRM receberia do bot, direto do resultado do motor. */
export function Painel({ leitura }: { leitura: Leitura | null }) {
  const r = leitura?.resultado
  const desfecho = r?.tipo === 'desfecho' ? r : null
  const vazio = <span className="text-slate-400">{PAINEL.nenhum}</span>

  return (
    <section
      aria-labelledby="painel-titulo"
      className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
    >
      <h2 id="painel-titulo" className="mb-2 text-base font-semibold">
        {PAINEL.titulo}
      </h2>
      <dl className="divide-y divide-slate-100">
        <Linha rotulo={PAINEL.fluxo}>{leitura ? INICIO.fluxo[leitura.fluxo] : vazio}</Linha>
        <Linha rotulo={PAINEL.passo}>
          {leitura?.passo ? <code className={codigo}>{leitura.passo}</code> : vazio}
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
                <code key={t} className={`${codigo} bg-indigo-50 text-indigo-800`}>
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
        <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
          {JSON.stringify(leitura.respostas, null, 2)}
        </pre>
      ) : (
        <p className="text-sm text-slate-400">{PAINEL.semRespostas}</p>
      )}

      <p className="mt-3 text-xs text-slate-500">
        {PAINEL.versaoRegras}: <code>{VERSAO_REGRAS}</code>. {PAINEL.nadaSalvo}
      </p>
    </section>
  )
}
