export type Autor = 'bot' | 'pessoa' | 'nota'

export interface Mensagem {
  id: string
  autor: Autor
  texto: string
}

export function Balao({ autor, texto }: Omit<Mensagem, 'id'>) {
  if (autor === 'nota') {
    return (
      <p className="mx-auto max-w-[90%] rounded-lg bg-amber-50 px-3 py-1.5 text-center text-xs text-amber-900 ring-1 ring-amber-200">
        {texto}
      </p>
    )
  }
  const pessoa = autor === 'pessoa'
  return (
    <div className={`flex ${pessoa ? 'justify-end' : 'justify-start'}`}>
      <p
        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug whitespace-pre-line shadow-sm ${
          pessoa
            ? 'rounded-br-md bg-indigo-600 text-white'
            : 'rounded-bl-md bg-white text-slate-900'
        }`}
      >
        <span className="sr-only">{pessoa ? 'Você: ' : 'Atendimento: '}</span>
        {texto}
      </p>
    </div>
  )
}
