import type { Balao as BalaoDados } from '@crmcore/juridico'

/** Balão de conversa: bot à esquerda (branco), pessoa à direita (verde), com hora e ✓✓. */
export function Balao({ balao, inicioDeGrupo }: { balao: BalaoDados; inicioDeGrupo: boolean }) {
  const pessoa = balao.autor === 'pessoa'
  return (
    <div
      className={`flex ${pessoa ? 'justify-end' : 'justify-start'} ${inicioDeGrupo ? 'mt-2' : ''}`}
    >
      <div
        className={`relative max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-1 text-[15px] leading-snug text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
          pessoa ? 'bg-[#d9fdd3]' : 'bg-white'
        } ${inicioDeGrupo ? (pessoa ? 'rounded-tr-none' : 'rounded-tl-none') : ''}`}
      >
        {inicioDeGrupo && (
          <span
            aria-hidden
            className={`absolute top-0 size-0 border-t-[8px] ${
              pessoa
                ? '-right-2 border-r-[8px] border-t-[#d9fdd3] border-r-transparent'
                : '-left-2 border-l-[8px] border-t-white border-l-transparent'
            }`}
          />
        )}
        <span className="sr-only">{pessoa ? 'Você: ' : 'Escritório: '}</span>
        <span className="break-words whitespace-pre-line">{balao.texto}</span>
        <span className="float-right mt-1.5 ml-2 flex translate-y-0.5 items-center gap-0.5 text-[11px] leading-none text-[#667781]">
          {balao.hora}
          {pessoa && (
            <span className="text-[#53bdeb]" aria-label="lida">
              ✓✓
            </span>
          )}
        </span>
      </div>
    </div>
  )
}

export function Digitando({ rotulo }: { rotulo: string }) {
  return (
    <div className="mt-2 flex justify-start">
      <div
        className="flex items-center gap-1 rounded-lg rounded-tl-none bg-white px-3 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"
        role="status"
        aria-label={rotulo}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-2 animate-bounce rounded-full bg-[#8696a0] motion-reduce:animate-none"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
    </div>
  )
}
