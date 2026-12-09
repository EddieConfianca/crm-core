/**
 * Rotas /api/interno/* só servem à rede interna do Docker (Evolution → app). O túnel da
 * Cloudflare sempre põe cf-connecting-ip/cf-ray: com eles, a rota finge que não existe.
 * Sem node:crypto: também roda no middleware (edge).
 */
export function veioDoTunel(headers: Headers): boolean {
  return headers.has('cf-connecting-ip') || headers.has('cf-ray')
}
