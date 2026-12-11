'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImageUp, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, type Conta } from '../../_lib/consultas'

const LADO_MAX = 256
const ARQUIVO_MAX = 5 * 1024 * 1024

/**
 * Reduz a imagem no navegador (até 256 px no maior lado) e devolve data URL WebP (PNG se o
 * navegador não gerar WebP). SVG entra como desenho e sai como imagem comum, por segurança.
 */
async function reduzir(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const w = Math.max(1, Math.round((img.naturalWidth || LADO_MAX) * escala))
    const h = Math.max(1, Math.round((img.naturalHeight || LADO_MAX) * escala))
    const tela = document.createElement('canvas')
    tela.width = w
    tela.height = h
    tela.getContext('2d')?.drawImage(img, 0, 0, w, h)
    const webp = tela.toDataURL('image/webp', 0.9)
    return webp.startsWith('data:image/webp') ? webp : tela.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Logo do escritório (Configurações > Conta). Grava na hora; aparece no topo da barra lateral. */
export function LogoConta({ logo, dono }: { logo: string | null; dono: boolean }) {
  const qc = useQueryClient()
  const entrada = useRef<HTMLInputElement>(null)

  const salvar = useMutation({
    mutationFn: (nova: string | null) =>
      api<Conta>('/conta', { method: 'PATCH', body: { logo: nova } }),
    onSuccess: (c) => {
      qc.setQueryData(chaves.conta, c)
      toast.success(c.logo ? 'Logo salva.' : 'Logo removida.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return
    if (!arquivo.type.startsWith('image/')) return toast.error('Escolha um arquivo de imagem.')
    if (arquivo.size > ARQUIVO_MAX) return toast.error('Imagem grande demais (máximo 5 MB).')
    try {
      salvar.mutate(await reduzir(arquivo))
    } catch {
      toast.error('Não deu para ler esta imagem. Tente PNG ou JPG.')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-[var(--afundado-shadow)]">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL do banco, sem otimização
          <img src={logo} alt="Logo do escritório" className="size-full object-contain p-1.5" />
        ) : (
          <span className="text-xs text-muted-foreground">Sem logo</span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Logo do escritório</span>
        <span className="text-xs text-muted-foreground">
          PNG, JPG, WebP ou SVG. Aparece no topo do menu.
        </span>
        {dono && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={salvar.isPending}
              onClick={() => entrada.current?.click()}
            >
              <ImageUp />
              {salvar.isPending ? 'Salvando…' : logo ? 'Trocar' : 'Enviar logo'}
            </Button>
            {logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={salvar.isPending}
                onClick={() => salvar.mutate(null)}
              >
                <Trash2 />
                Remover
              </Button>
            )}
          </div>
        )}
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          void escolher(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}
