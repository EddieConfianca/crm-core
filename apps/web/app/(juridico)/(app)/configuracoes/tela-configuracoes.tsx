'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { SecaoAgenda } from './secao-agenda'
import { SecaoAssinatura } from './secao-assinatura'
import { SecaoBeneficios } from './secao-beneficios'
import { SecaoLembretes } from './secao-lembretes'
import { SecaoMarca } from './secao-marca'
import { SecaoTextos } from './secao-textos'
import { SecaoConta } from './secao-conta'
import { SecaoFunis } from './secao-funis'
import { SecaoMembros } from './secao-membros'
import { SecaoPublicacoes } from './secao-publicacoes'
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
  { id: 'publicacoes', nome: 'Publicações', Componente: SecaoPublicacoes },
  { id: 'assinatura', nome: 'Assinatura', Componente: SecaoAssinatura },
  { id: 'campos', nome: 'Campos do escritório' },
  { id: 'nomes', nome: 'Nomes no sistema' },
  { id: 'chaves', nome: 'Integrações e chaves' },
  { id: 'marca', nome: 'Kit de Marca', Componente: SecaoMarca },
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
      <h1 className="sr-only">Configurações</h1>
      <div className="flex flex-col items-start gap-5 md:flex-row">
        <nav
          aria-label="Seções"
          className="glass flex w-full flex-col gap-0.5 rounded-[24px] p-3.5 md:w-60 md:shrink-0"
        >
          <span aria-hidden className="px-3.5 pt-1.5 pb-2.5 font-display text-xl font-medium">
            Configurações
          </span>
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
                  'flex h-10 items-center rounded-[14px] px-3 text-left whitespace-nowrap text-sm font-medium text-foreground/80',
                  ativa ? 'bg-foreground !text-background' : 'hover:bg-secondary',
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
        {atual.id === 'marca' ? (
          // O Kit de Marca monta os próprios cartões (prancha do canvas).
          <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
            <Componente />
          </div>
        ) : (
          <section className="glass flex w-full min-w-0 flex-1 flex-col gap-4 rounded-[24px] p-6">
            <Componente />
          </section>
        )}
      </div>
    </>
  )
}
