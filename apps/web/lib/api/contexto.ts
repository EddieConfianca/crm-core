import { ApiError } from './erros'
import { clienteDaRequisicao, tokenBearer, type Supabase } from './supabase'

export type Papel = 'dono' | 'admin' | 'membro'

export interface Contexto {
  supabase: Supabase
  usuario: { id: string; nome: string; email: string; papel: Papel }
  conta: { id: string; nome: string; slug: string; plano: string; fusoHorario: string }
}

interface LinhaUsuario {
  id: string
  nome: string
  email: string
  papel: Papel
  conta: { id: string; nome: string; slug: string; plano: string; fuso_horario: string } | null
}

/** Valida a sessão (JWT) e carrega usuário + conta sob RLS. */
export async function exigirUsuario(req: Request): Promise<Contexto> {
  const supabase = clienteDaRequisicao(req)
  const token = tokenBearer(req)
  const { data, error } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser()
  if (error || !data.user) throw new ApiError('NAO_AUTENTICADO', 'Sessão inválida ou expirada.')

  const { data: linha, error: e2 } = await supabase
    .from('usuario')
    .select('id, nome, email, papel, conta:conta_id(id, nome, slug, plano, fuso_horario)')
    .eq('id', data.user.id)
    .maybeSingle<LinhaUsuario>()
  if (e2) throw new ApiError('ERRO_INTERNO', 'Erro inesperado.')
  // Usuário desativado ou sem conta: a RLS esconde a própria linha.
  if (!linha?.conta) throw new ApiError('SEM_PERMISSAO', 'Usuário sem conta ativa.')

  return {
    supabase,
    usuario: { id: linha.id, nome: linha.nome, email: linha.email, papel: linha.papel },
    conta: {
      id: linha.conta.id,
      nome: linha.conta.nome,
      slug: linha.conta.slug,
      plano: linha.conta.plano,
      fusoHorario: linha.conta.fuso_horario,
    },
  }
}
