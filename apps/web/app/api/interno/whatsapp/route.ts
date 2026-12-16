// Webhook da Evolution API (MESSAGES_UPSERT) para o bot de triagem (E8).
// Só na rede interna do Docker: http://app:3000/api/interno/whatsapp?segredo=...
// Não é publicado no túnel (pedido vindo pela Cloudflare responde 404).

import { lerConfigBot } from '@/lib/bot/config'
import { botDoProcesso } from '@/lib/bot/processo'
import { segredoConfere, veioDoTunel } from '@/lib/bot/segredo'
import { ApiError, respostaErro } from '@/lib/api/erros'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<Response> {
  if (veioDoTunel(req.headers)) return new Response(null, { status: 404 })
  const config = lerConfigBot()
  const recebido =
    new URL(req.url).searchParams.get('segredo') ??
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    null
  if (!segredoConfere(recebido, config.segredo)) {
    return respostaErro(new ApiError('NAO_AUTENTICADO', 'Segredo do webhook inválido.'))
  }

  const corpo = await req.json().catch(() => null)
  if (!corpo) return respostaErro(new ApiError('VALIDACAO', 'Corpo inválido.'))

  const { bot, fila } = botDoProcesso()
  try {
    const r = await bot.receber(corpo)
    if (r) fila.agendar(r.conversaId)
    return Response.json({ ok: true, responder: Boolean(r) })
  } catch (e) {
    console.error(`[bot] erro ao receber mensagem: ${(e as Error).message}`)
    return respostaErro(e)
  }
}
