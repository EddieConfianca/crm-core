// Webhook da Meta para Instagram e Facebook (Messenger), E8, 16/12.
// Público (publicado pelo túnel, porque a Meta chama de fora): cada chamada é conferida pela
// assinatura HMAC com o segredo do app (META_APP_SECRET), que é do app no portfólio do próprio
// cliente. Sem Instagram/Facebook configurados no .env, responde 404.

import { lerConfigBot, metaConfigurada } from '@/lib/bot/config'
import { assinaturaMetaConfere } from '@/lib/bot/meta'
import { botDoProcesso } from '@/lib/bot/processo'
import { segredoConfere } from '@/lib/bot/segredo'

export const dynamic = 'force-dynamic'

/** Verificação do webhook no painel da Meta: devolve hub.challenge se o token conferir. */
export async function GET(req: Request): Promise<Response> {
  const meta = lerConfigBot().meta
  if (!metaConfigurada(meta)) return new Response(null, { status: 404 })
  const q = new URL(req.url).searchParams
  if (
    q.get('hub.mode') === 'subscribe' &&
    segredoConfere(q.get('hub.verify_token'), meta.tokenVerificacao)
  ) {
    return new Response(q.get('hub.challenge') ?? '', { status: 200 })
  }
  return new Response(null, { status: 403 })
}

export async function POST(req: Request): Promise<Response> {
  const config = lerConfigBot()
  if (!metaConfigurada(config.meta)) return new Response(null, { status: 404 })
  const bruto = await req.text()
  if (
    !assinaturaMetaConfere(bruto, req.headers.get('x-hub-signature-256'), config.meta.segredoApp)
  ) {
    return new Response(null, { status: 401 })
  }
  let corpo: unknown
  try {
    corpo = JSON.parse(bruto)
  } catch {
    return new Response(null, { status: 400 })
  }
  const { bot, fila } = botDoProcesso()
  try {
    for (const conversaId of await bot.receberMeta(corpo)) fila.agendar(conversaId)
  } catch (e) {
    // A Meta reenvia se não receber 200; o erro fica no log (sem texto da mensagem).
    console.error(`[bot] erro ao receber da Meta: ${(e as Error).message}`)
    return new Response(null, { status: 500 })
  }
  return new Response('EVENT_RECEIVED', { status: 200 })
}
