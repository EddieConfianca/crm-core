'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'
import { useAlternarTarefa } from '../_lib/consultas'
import { diaRelativo, hora, quando } from '../_lib/formato'
import { TIPOS_TAREFA } from '../_lib/rotulos'
import type { Tarefa } from '../_lib/tipos'
import { linha, Selo, SeloBeneficio } from './ui'

/** Texto do vencimento: "hoje 14:00", "venceu 04/12", "08/12 10:00". */
export function textoVencimento(t: Tarefa, fuso?: string, agora = new Date()): string {
  if (!t.dataVencimento) return 'sem data'
  const atrasada = !t.concluida && new Date(t.dataVencimento) < agora
  const dia = diaRelativo(t.dataVencimento, fuso, agora)
  if (atrasada && dia !== 'hoje') return `venceu ${dia}`
  return t.diaInteiro ? `${dia} · dia inteiro` : `${dia} ${hora(t.dataVencimento, fuso)}`
}

export function rodapeTarefa(t: Tarefa, fuso?: string): string {
  const autor = t.autor?.nome ? ` por ${t.autor.nome.split(' ')[0]}` : ''
  if (t.concluida && t.concluidaEm) return `concluída ${quando(t.concluidaEm, fuso)}`
  return `criada ${diaRelativo(t.criadoEm, fuso)}${autor}`
}

/**
 * Tarefa com caixa de marcar (concluir / reabrir). `compacta` é a linha do Início e das fichas;
 * a completa (Tarefas) mostra tipo, cliente, atendimento e quem criou.
 */
export function LinhaTarefa({
  tarefa: t,
  fuso,
  compacta = false,
  soHora = false,
}: {
  tarefa: Tarefa
  fuso?: string
  compacta?: boolean
  /** Lista do dia (Início): mostra só a hora. */
  soHora?: boolean
}) {
  const alternar = useAlternarTarefa()
  const atrasada = !t.concluida && !!t.dataVencimento && new Date(t.dataVencimento) < new Date()
  const ocupada = alternar.isPending

  const titulo = (
    <span
      className={cn(
        'text-sm font-medium',
        t.concluida ? 'text-muted-foreground line-through' : 'text-foreground',
      )}
    >
      {t.titulo}
    </span>
  )

  const vinculos = (
    <>
      {t.contato && (
        <Link href={`/clientes/${t.contato.id}`} className="text-primary hover:text-primary-hover">
          {t.contato.nome}
        </Link>
      )}
      {t.negocio && (
        <>
          {t.contato && ' · '}
          <Link
            href={`/atendimentos/${t.negocio.id}`}
            className="text-primary hover:text-primary-hover"
          >
            {t.negocio.servico?.nome ?? 'Atendimento'}
          </Link>
        </>
      )}
    </>
  )

  return (
    <div className={cn(linha, 'items-start')}>
      <input
        type="checkbox"
        aria-label={t.concluida ? `Reabrir: ${t.titulo}` : `Concluir: ${t.titulo}`}
        checked={t.concluida}
        disabled={ocupada}
        onChange={() => alternar.mutate({ id: t.id, concluida: t.concluida })}
        className="mt-0.5 size-[18px] shrink-0 cursor-pointer accent-primary"
      />
      {!compacta && <Selo className="mt-px">{TIPOS_TAREFA[t.tipo]}</Selo>}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {titulo}
        {compacta ? (
          <span className="text-[13px] text-muted-foreground">
            {TIPOS_TAREFA[t.tipo]}
            {(t.contato || t.negocio) && ' · '}
            {vinculos}
          </span>
        ) : (
          <>
            {(t.contato || t.negocio) && (
              <span className="text-[13px] text-muted-foreground">{vinculos}</span>
            )}
            <span className="text-xs text-muted-foreground">{rodapeTarefa(t, fuso)}</span>
          </>
        )}
      </span>
      {!compacta && t.negocio?.servico && (
        <span className="hidden sm:block">
          <SeloBeneficio nome={t.negocio.servico.nome} cor={t.negocio.servico.cor} />
        </span>
      )}
      <span
        className={cn(
          'text-[13px] font-medium whitespace-nowrap',
          atrasada ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground',
        )}
      >
        {soHora && t.dataVencimento
          ? t.diaInteiro
            ? 'dia inteiro'
            : hora(t.dataVencimento, fuso)
          : textoVencimento(t, fuso)}
      </span>
    </div>
  )
}
