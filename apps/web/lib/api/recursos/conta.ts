import { camelizar } from '../caso'
import { ApiError } from '../erros'
import { checar, json } from '../resposta'
import { rota } from '../rota'
import { exigirAlgumCampo, lerCorpo, textoObrigatorio, z } from '../validacao'

// GET/PATCH /conta: dados do escritório na tela de Configurações (E10, passo 7). Sob RLS:
// todos da conta leem; só o dono altera (policy update_conta). Auditoria pelo trigger
// trg_conta_auditoria. Slug e plano não mudam por aqui. Logo: data URL (null remove).
// Cor da marca (Kit de Marca): #rrggbb; null volta à cor padrão.

const COLUNAS = 'id, nome, slug, plano, fuso_horario, logo, cor_marca, criado_em'

// Mesma regra da constraint conta_logo_formato: data URL de PNG, JPEG ou WebP.
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/
const LOGO_MAX = 300_000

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
  logo: z
    .string()
    .max(LOGO_MAX, 'Logo grande demais: use uma imagem menor.')
    .regex(LOGO, 'Logo inválida: use PNG, JPG ou WebP.')
    .nullable()
    .optional(),
  corMarca: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^#[0-9a-f]{6}$/, 'Cor inválida: use o formato #7c3aed.')
    .nullable()
    .optional(),
})

export const atualizar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  if (ctx.usuario.papel !== 'dono')
    throw new ApiError('SEM_PERMISSAO', 'Só o dono altera os dados da conta.')
  const mudar: Record<string, string | null> = {}
  if (b.nome !== undefined) mudar.nome = b.nome
  if (b.fusoHorario !== undefined) mudar.fuso_horario = b.fusoHorario
  if (b.logo !== undefined) mudar.logo = b.logo
  if (b.corMarca !== undefined) mudar.cor_marca = b.corMarca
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
