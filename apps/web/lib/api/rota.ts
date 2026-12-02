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
