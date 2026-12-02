import type { PostgrestError } from '@supabase/supabase-js'
import { ZodError } from 'zod'

// Formato único de erro (docs/core/endpoints-api.md): { error: { code, message, details } }.
export type CodigoErro =
  | 'VALIDACAO'
  | 'NAO_AUTENTICADO'
  | 'SEM_PERMISSAO'
  | 'NAO_ENCONTRADO'
  | 'CONFLITO'
  | 'REGRA_NEGOCIO'
  | 'RATE_LIMIT'
  | 'ERRO_INTERNO'

const STATUS: Record<CodigoErro, number> = {
  VALIDACAO: 400,
  NAO_AUTENTICADO: 401,
  SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404,
  CONFLITO: 409,
  REGRA_NEGOCIO: 422,
  RATE_LIMIT: 429,
  ERRO_INTERNO: 500,
}

export interface DetalheErro {
  field?: string
  message: string
}

export class ApiError extends Error {
  constructor(
    readonly code: CodigoErro,
    message: string,
    readonly details: DetalheErro[] = [],
  ) {
    super(message)
  }

  get status(): number {
    return STATUS[this.code]
  }
}

export const naoEncontrado = (recurso: string) =>
  new ApiError('NAO_ENCONTRADO', `${recurso} não encontrado.`)

export const validacao = (message: string, field?: string) =>
  new ApiError('VALIDACAO', message, field ? [{ field, message }] : [])

/** Converte erro do PostgREST/Postgres no erro da API. */
export function erroDoBanco(e: PostgrestError): ApiError {
  switch (e.code) {
    case '23505':
      return new ApiError('CONFLITO', 'Registro duplicado.')
    case '42501':
      return new ApiError('SEM_PERMISSAO', 'Sem permissão para esta operação.')
    case 'CRM01':
      return new ApiError('REGRA_NEGOCIO', e.message)
    case 'CRM02':
      return new ApiError('VALIDACAO', 'Referência inválida.', [
        { field: e.details ?? undefined, message: 'Não pertence a esta conta.' },
      ])
    // CRM03–CRM05: funções de integração (supabase/migrations/*_integracao_atendimento.sql).
    // A mensagem é escrita na função, em português, sem dados da requisição.
    case 'CRM03':
      return new ApiError('VALIDACAO', e.message, [
        { field: e.details || undefined, message: e.message },
      ])
    case 'CRM04':
      return new ApiError('NAO_ENCONTRADO', e.message)
    case 'CRM05':
      return new ApiError('CONFLITO', e.message)
    case '23503':
      // FK: na prática, apagar algo ainda referenciado (referências da requisição são
      // conferidas antes de gravar).
      return new ApiError('CONFLITO', 'Registro vinculado a outros dados.')
    case '23502':
    case '23514':
    case '22P02':
    case '22007':
    case '22008':
      return new ApiError('VALIDACAO', 'Dados inválidos.')
    case 'PGRST116':
      return new ApiError('NAO_ENCONTRADO', 'Recurso não encontrado.')
    default:
      // Só o código vai para o log: nunca dados da requisição (CLAUDE.md, regra 6).
      console.error('Erro do banco', e.code)
      return new ApiError('ERRO_INTERNO', 'Erro inesperado.')
  }
}

export function detalhesZod(e: ZodError): DetalheErro[] {
  return e.issues.map((i) => ({ field: i.path.join('.') || undefined, message: i.message }))
}

export function respostaErro(e: unknown): Response {
  let erro: ApiError
  if (e instanceof ApiError) erro = e
  else if (e instanceof ZodError)
    erro = new ApiError('VALIDACAO', 'Dados inválidos.', detalhesZod(e))
  else {
    console.error('Erro inesperado na API', e instanceof Error ? e.name : typeof e)
    erro = new ApiError('ERRO_INTERNO', 'Erro inesperado.')
  }
  return Response.json(
    { error: { code: erro.code, message: erro.message, details: erro.details } },
    { status: erro.status },
  )
}
