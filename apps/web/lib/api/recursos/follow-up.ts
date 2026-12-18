import { LEMBRETES_PADRAO, type Lembrete } from '../../atendimento/follow-up'
import { ApiError } from '../erros'
import { checar, json } from '../resposta'
import { rota } from '../rota'
import { idDaRota, lerCorpo, textoObrigatorio, z } from '../validacao'
import { exigirModulo } from './conversas'

// Lembretes (follow-up) por funil (18/12): intervalos e textos da Deyzi quando a equipe
// devolve a conversa ao bot. Sem configuração, vale o padrão (3 × 24 h).

/** GET /atendimento/follow-up: cada funil da conta com os seus lembretes (ou o padrão). */
export const listar = rota(async ({ ctx }) => {
  await exigirModulo(ctx)
  const [funis, cfgs] = await Promise.all([
    ctx.supabase
      .from('pipeline')
      .select('id, nome')
      .eq('arquivado', false)
      .order('padrao', { ascending: false })
      .order('nome'),
    ctx.supabase.from('follow_up_funil').select('pipeline_id, ativo, lembretes'),
  ])
  const porFunil = new Map(
    (checar(cfgs) as { pipeline_id: string; ativo: boolean; lembretes: Lembrete[] }[]).map((c) => [
      c.pipeline_id,
      c,
    ]),
  )
  return json({
    padrao: LEMBRETES_PADRAO,
    data: (checar(funis) as { id: string; nome: string }[]).map((f) => {
      const c = porFunil.get(f.id)
      return {
        pipelineId: f.id,
        nome: f.nome,
        personalizado: !!c,
        ativo: c?.ativo ?? true,
        lembretes: c?.lembretes ?? LEMBRETES_PADRAO,
      }
    }),
  })
})

const schema = z.strictObject({
  ativo: z.boolean(),
  lembretes: z
    .array(
      z.strictObject({
        horas: z.number().int().min(1).max(720),
        texto: textoObrigatorio(1000),
      }),
    )
    .min(1)
    .max(6),
})

/** PUT /atendimento/follow-up/:pipelineId: só admin. Vale para as próximas devoluções. */
export const definir = rota<{ pipelineId: string }>(async ({ req, params, ctx }) => {
  await exigirModulo(ctx)
  if (ctx.usuario.papel !== 'dono' && ctx.usuario.papel !== 'admin') {
    throw new ApiError('SEM_PERMISSAO', 'Só administradores configuram os lembretes.')
  }
  const pipelineId = idDaRota(params.pipelineId, 'Funil')
  const b = await lerCorpo(req, schema)
  const funil = checar(
    await ctx.supabase.from('pipeline').select('id').eq('id', pipelineId).maybeSingle(),
  )
  if (!funil) throw new ApiError('NAO_ENCONTRADO', 'Funil não encontrado.')
  checar(
    await ctx.supabase
      .from('follow_up_funil')
      .upsert(
        { conta_id: ctx.conta.id, pipeline_id: pipelineId, ativo: b.ativo, lembretes: b.lembretes },
        { onConflict: 'pipeline_id' },
      ),
  )
  return json({ pipelineId, personalizado: true, ...b })
})
