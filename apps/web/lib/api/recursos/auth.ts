import { json } from '../resposta'
import { rota } from '../rota'

export const me = rota(async ({ ctx }) => {
  const admin = ctx.usuario.papel === 'dono' || ctx.usuario.papel === 'admin'
  return json({
    usuario: ctx.usuario,
    conta: ctx.conta,
    permissoes: {
      podeImportar: admin,
      podeExportar: admin,
      podeConvidar: admin,
      podeAutomatizar: admin,
      podeVerAuditoria: ctx.usuario.papel === 'dono',
    },
  })
})
