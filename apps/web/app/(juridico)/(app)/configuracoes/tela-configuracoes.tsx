'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Cabecalho } from '../../_componentes/ui'
import { SecaoAgenda } from './secao-agenda'
import { SecaoBeneficios } from './secao-beneficios'
import { SecaoLembretes } from './secao-lembretes'
import { SecaoTextos } from './secao-textos'
import { SecaoConta } from './secao-conta'
import { SecaoFunis } from './secao-funis'
import { SecaoMembros } from './secao-membros'
import { SecaoSeguranca } from './secao-seguranca'

// Configurações (protótipo Configuracoes.dc.html). No MVP: funis e etapas, membros (leitura),
// benefícios, conta e segurança (trocar senha). As outras seções do protótipo aparecem desativadas ("em breve").

const SECOES = [
  { id: 'funis', nome: 'Funis e etapas', Componente: SecaoFunis },
  { id: 'membros', nome: 'Membros', Componente: SecaoMembros },
  { id: 'beneficios', nome: 'Benefícios', Componente: SecaoBeneficios },
  { id: 'agenda', nome: 'Agenda', Componente: SecaoAgenda },
  { id: 'textos', nome: 'Textos padrão', Componente: SecaoTextos },
  { id: 'lembretes', nome: 'Lembretes (follow-up)', Componente: SecaoLembretes },
  { id: 'campos', nome: 'Campos do escritório' },
  { id: 'nomes', nome: 'Nomes no sistema' },
  { id: 'chaves', nome: 'Integrações e chaves' },
  { id: 'conta', nome: 'Conta', Componente: SecaoConta },
  { id: 'seguranca', nome: 'Segurança', Componente: SecaoSeguranca },
] as const

export function TelaConfiguracoes() {
  const busca = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const atual = SECOES.find((s) => s.id === busca.get('secao') && 'Componente' in s) ?? SECOES[0]
  const Componente = 'Componente' in atual ? atual.Componente : SecaoFunis

  return (
    <>
      <Cabecalho titulo="Configurações" />
      <div className="flex flex-col items-start gap-3.5 md:flex-row">
        <nav
          aria-label="Seções"
          className="glass flex w-full flex-col gap-0.5 rounded-2xl p-2 md:w-60 md:shrink-0"
        >
          {SECOES.map((s) => {
            const pronta = 'Componente' in s
            const ativa = s.id === atual.id
            return (
              <button
                key={s.id}
                type="button"
                disabled={!pronta}
                aria-current={ativa ? 'page' : undefined}
                onClick={() => router.replace(`${caminho}?secao=${s.id}`, { scroll: false })}
                className={cn(
                  'flex h-9 items-center rounded-lg px-2.5 text-left whitespace-nowrap text-sm font-medium text-foreground/80',
                  ativa ? 'bg-accent text-accent-foreground' : 'hover:bg-slate-900/[0.04]',
                  !pronta && 'cursor-not-allowed text-[#8a8995] hover:bg-transparent',
                )}
              >
                {s.nome}
                {!pronta && (
                  <span className="ml-auto pl-2 text-[11px] font-normal whitespace-nowrap">
                    em breve
                  </span>
                )}
              </button>
            )
          })}
        </nav>
        <section className="glass flex w-full min-w-0 flex-1 flex-col gap-4 rounded-2xl p-5">
          <Componente />
        </section>
      </div>
    </>
  )
}
