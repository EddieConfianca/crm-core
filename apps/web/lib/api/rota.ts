import { exigirUsuario, type Contexto } from './contexto'
import { respostaErro } from './erros'

export interface Requisicao<P> {
  req: Request
  params: P
  ctx: Contexto
}

type Params = Record<string, string>

/**
 * Route handler autenticado: valida a sessão, carrega usuário e conta, e converte
 * qualquer erro no formato único da API.
 */
export function rota<P extends Params = Params>(handler: (r: Requisicao<P>) => Promise<Response>) {
  return async (req: Request, segmento: { params: Promise<P> }): Promise<Response> => {
    try {
      const ctx = await exigirUsuario(req)
      const params = (await segmento?.params) ?? ({} as P)
      return await handler({ req, params, ctx })
    } catch (e) {
      return respostaErro(e)
    }
  }
}

/**
 * Route handler público (link de assinatura, verificação): sem sessão, mesmo formato de erro.
 * Quem usa isto acha a conta por uma credencial própria (hash do token), nunca pelo corpo.
 */
export function rotaPublica<P extends Params = Params>(
  handler: (r: { req: Request; params: P }) => Promise<Response>,
) {
  return async (req: Request, segmento: { params: Promise<P> }): Promise<Response> => {
    try {
      const params = (await segmento?.params) ?? ({} as P)
      return await handler({ req, params })
    } catch (e) {
      return respostaErro(e)
    }
  }
}
