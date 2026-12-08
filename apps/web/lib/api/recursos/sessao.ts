import { NextResponse } from 'next/server'
import { ApiError, respostaErro } from '../erros'
import { clienteComCookies } from '../supabase'
import { lerCorpo, z } from '../validacao'

// Login e logout do app web (rotas públicas). A sessão fica em cookie httpOnly;
// o navegador nunca vê o token nem as chaves do Supabase.

type Cookie = { name: string; value: string; options: Record<string, unknown> }

function aplicar(res: NextResponse, cookies: Cookie[]) {
  for (const c of cookies) res.cookies.set(c.name, c.value, c.options)
  return res
}

const loginSchema = z.strictObject({
  email: z.email('E-mail inválido.').max(200),
  senha: z.string().min(1, 'Informe a senha.').max(200),
})

export async function login(req: Request): Promise<Response> {
  try {
    const b = await lerCorpo(req, loginSchema)
    const pendentes: Cookie[] = []
    const sb = clienteComCookies(req, (lista) => pendentes.push(...lista))
    const { data, error } = await sb.auth.signInWithPassword({ email: b.email, password: b.senha })
    if (error || !data.user) {
      if (error?.status === 429) {
        throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Espere alguns minutos.')
      }
      throw new ApiError('NAO_AUTENTICADO', 'E-mail ou senha incorretos.')
    }
    return aplicar(NextResponse.json({ ok: true }), pendentes)
  } catch (e) {
    return respostaErro(e)
  }
}

export async function logout(req: Request): Promise<Response> {
  try {
    const pendentes: Cookie[] = []
    const sb = clienteComCookies(req, (lista) => pendentes.push(...lista))
    // Mesmo se o Auth falhar, os cookies saem (scope local não chama o servidor).
    const { error } = await sb.auth.signOut()
    if (error) await sb.auth.signOut({ scope: 'local' })
    return aplicar(new NextResponse(null, { status: 204 }), pendentes)
  } catch (e) {
    return respostaErro(e)
  }
}
