import { camelizar } from '../caso'
import { ApiError } from '../erros'
import { checar, json } from '../resposta'
import { rota } from '../rota'
import { exigirAlgumCampo, lerCorpo, textoObrigatorio, z } from '../validacao'

// GET/PATCH /conta: dados do escritório na tela de Configurações (E10, passo 7). Sob RLS:
// todos da conta leem; só o dono altera (policy update_conta). Auditoria pelo trigger
// trg_conta_auditoria. Slug e plano não mudam por aqui.

const COLUNAS = 'id, nome, slug, plano, fuso_horario, criado_em'

function fusoValido(fuso: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: fuso })
    return true
  } catch {
    return false
  }
}

export const obter = rota(async ({ ctx }) => {
  const linha = checar(await ctx.supabase.from('conta').select(COLUNAS).single())
  return json(camelizar(linha))
})

const atualizarSchema = z.strictObject({
  nome: textoObrigatorio(120).optional(),
  fusoHorario: z
    .string()
    .trim()
    .refine(fusoValido, 'Fuso horário inválido (use o formato America/Manaus).')
    .optional(),
})

export const atualizar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  if (ctx.usuario.papel !== 'dono')
    throw new ApiError('SEM_PERMISSAO', 'Só o dono altera os dados da conta.')
  const mudar: Record<string, string> = {}
  if (b.nome !== undefined) mudar.nome = b.nome
  if (b.fusoHorario !== undefined) mudar.fuso_horario = b.fusoHorario
  const linha = checar(
    await ctx.supabase
      .from('conta')
      .update(mudar)
      .eq('id', ctx.conta.id)
      .select(COLUNAS)
      .maybeSingle(),
  )
  // A RLS também barra quem não é dono: sem linha, sem permissão.
  if (!linha) throw new ApiError('SEM_PERMISSAO', 'Só o dono altera os dados da conta.')
  return json(camelizar(linha))
})
