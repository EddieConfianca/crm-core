import { z } from 'zod'
import { ApiError, naoEncontrado, validacao } from './erros'

// Mensagens de validação em português (textos de UI e de API em português).
z.config(z.locales.ptBR())

export { z }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Id da URL. Id malformado = recurso inexistente (404), igual a id de outra conta. */
export function idDaRota(valor: string | undefined, recurso: string): string {
  if (!valor || !UUID.test(valor)) throw naoEncontrado(recurso)
  return valor
}

export async function lerCorpo<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  let corpo: unknown
  try {
    const texto = await req.text()
    corpo = texto ? JSON.parse(texto) : {}
  } catch {
    throw validacao('JSON inválido.')
  }
  return schema.parse(corpo)
}

export function lerQuery<S extends z.ZodType>(req: Request, schema: S): z.output<S> {
  return schema.parse(Object.fromEntries(new URL(req.url).searchParams))
}

// Blocos comuns de schema.
export const uuid = z.uuid()
export const texto = (max = 2000) => z.string().trim().max(max)
export const textoObrigatorio = (max = 200) => z.string().trim().min(1).max(max)
export const booleano = z.enum(['true', 'false']).transform((v) => v === 'true')
export const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve ser hexadecimal (#RRGGBB).')

/** Corpo de PATCH não pode ser vazio. */
export function exigirAlgumCampo(obj: Record<string, unknown>): void {
  if (Object.values(obj).every((v) => v === undefined)) {
    throw new ApiError('VALIDACAO', 'Nenhum campo para atualizar.')
  }
}
