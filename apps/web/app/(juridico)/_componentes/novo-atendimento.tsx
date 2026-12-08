'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { api, mensagemDeErro } from '../_lib/api'
import { chaves, useBeneficios, useFunis } from '../_lib/consultas'
import type { Atendimento } from '../_lib/tipos'
import { BuscaCliente } from './busca-cliente'
import { Campo, Selecao } from './campos'
import { EscolhaFunil, etapaEscolhida, lerValor, type ValorFunil } from './escolha-funil'

/** Abre atendimento para um cliente (benefício, funil, etapa e valor). */
export function NovoAtendimento({
  cliente,
  aberto,
  aoFechar,
  aoCriar,
  funilInicial,
  etapaInicial,
}: {
  /** Sem cliente, o diálogo pede para buscar um. */
  cliente: { id: string; nome: string } | null
  aberto: boolean
  aoFechar: () => void
  aoCriar?: (a: Atendimento) => void
  funilInicial?: string
  etapaInicial?: string
}) {
  const qc = useQueryClient()
  const beneficios = useBeneficios(true)
  const funis = useFunis()
  const [servicoId, setServicoId] = useState('')
  const [escolhido, setEscolhido] = useState<{ id: string; nome: string } | null>(null)
  const [funil, setFunil] = useState<ValorFunil>({
    pipelineId: funilInicial ?? '',
    etapaId: etapaInicial ?? '',
    valor: '',
  })
  const alvo = cliente ?? escolhido
  // Reabre o diálogo na coluna clicada (kanban).
  const [chave, setChave] = useState('')
  const chaveAtual = `${aberto}|${funilInicial}|${etapaInicial}`
  if (chave !== chaveAtual) {
    setChave(chaveAtual)
    if (aberto) setFunil({ pipelineId: funilInicial ?? '', etapaId: etapaInicial ?? '', valor: '' })
  }
  const [salvando, setSalvando] = useState(false)

  async function criar() {
    if (!alvo) return
    const valor = lerValor(funil.valor)
    if (valor === undefined) {
      toast.error('Valor estimado inválido.')
      return
    }
    setSalvando(true)
    try {
      const a = await api<Atendimento>('/negocios', {
        body: {
          contatoId: alvo.id,
          servicoId: servicoId || null,
          ...etapaEscolhida(funil, funis.data),
          valor,
        },
      })
      qc.invalidateQueries({ queryKey: chaves.atendimentos })
      qc.invalidateQueries({ queryKey: chaves.clientes })
      toast.success('Atendimento aberto.')
      setServicoId('')
      setEscolhido(null)
      aoCriar?.(a)
      aoFechar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo atendimento</DialogTitle>
          <DialogDescription>
            {cliente ? `Cliente: ${cliente.nome}` : 'Escolha o cliente, o benefício e a etapa.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {!cliente && (
            <Campo rotulo="Cliente" htmlFor="na-cliente" className="col-span-2">
              <BuscaCliente id="na-cliente" valor={escolhido} aoMudar={setEscolhido} />
            </Campo>
          )}
          <Campo rotulo="Benefício" htmlFor="na-ben" className="col-span-2">
            <Selecao id="na-ben" value={servicoId} onChange={(e) => setServicoId(e.target.value)}>
              <option value="">Sem benefício</option>
              {beneficios.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <EscolhaFunil valor={funil} aoMudar={setFunil} prefixo="na" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button onClick={criar} disabled={salvando || !alvo}>
            Abrir atendimento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
