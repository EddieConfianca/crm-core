import { formatoValido, hashDaChave, prefixoDaChave } from './chave-api'
import { ApiError, respostaErro } from './erros'
import { checar } from './resposta'
import type { Supabase } from './supabase'
import { tokenBearer } from './supabase'
import { clienteServico } from './supabase-servico'

// Autenticação das rotas de integração (n8n) por chave de API da conta.
// Authorization: Bearer crm_<...>. A conta vem SEMPRE da chave, nunca do corpo.

export type Escopo = 'atendimento'

export interface ContextoIntegracao {
  /** Cliente service_role: ignora RLS. Toda consulta filtra por `contaId`. */
  db: Supabase
  contaId: string
  /** Usuário de sistema ("Bot") que assina as ações desta chave. */
  usuarioSistemaId: string
  chaveId: string
}

interface LinhaChave {
  id: string
  conta_id: string
  prefixo: string
  escopos: string[]
  usuario_sistema_id: string | null
  ultimo_uso_em: string | null
  revogada_em: string | null
}

const INVALIDA = () => new ApiError('NAO_AUTENTICADO', 'Chave de API inválida ou revogada.')

/** Intervalo mínimo entre gravações de ultimo_uso_em (evita um UPDATE por requisição). */
const INTERVALO_ULTIMO_USO_MS = 60_000

export async function exigirChave(req: Request, escopo: Escopo): Promise<ContextoIntegracao> {
  const chave = tokenBearer(req)
  if (!chave || !formatoValido(chave)) throw INVALIDA()

  const db = clienteServico()
  const linha = checar(
    await db
      .from('chave_api')
      .select('id, conta_id, prefixo, escopos, usuario_sistema_id, ultimo_uso_em, revogada_em')
      .eq('hash', hashDaChave(chave))
      .maybeSingle(),
  ) as LinhaChave | null
  // Desconhecida e revogada respondem igual: não revela se a chave existiu.
  if (!linha || linha.revogada_em || linha.prefixo !== prefixoDaChave(chave)) throw INVALIDA()

  if (!linha.escopos.includes(escopo)) {
    throw new ApiError('SEM_PERMISSAO', `Chave sem o escopo "${escopo}".`)
  }

  const [modulo, bot] = await Promise.all([
    db
      .from('conta_modulo')
      .select('id')
      .eq('conta_id', linha.conta_id)
      .eq('modulo', escopo)
      .eq('ativo', true)
      .maybeSingle(),
    linha.usuario_sistema_id
      ? db
          .from('usuario')
          .select('id')
          .eq('id', linha.usuario_sistema_id)
          .eq('conta_id', linha.conta_id)
          .eq('ativo', true)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (!checar(modulo)) {
    throw new ApiError('SEM_PERMISSAO', `Módulo "${escopo}" não está ativo nesta conta.`)
  }
  if (!checar(bot)) {
    throw new ApiError('SEM_PERMISSAO', 'Chave sem usuário de sistema ativo.')
  }

  await registrarUso(db, linha)

  return {
    db,
    contaId: linha.conta_id,
    usuarioSistemaId: linha.usuario_sistema_id!,
    chaveId: linha.id,
  }
}

async function registrarUso(db: Supabase, linha: LinhaChave): Promise<void> {
  const agora = Date.now()
  if (linha.ultimo_uso_em && agora - Date.parse(linha.ultimo_uso_em) < INTERVALO_ULTIMO_USO_MS) {
    return
  }
  const limite = new Date(agora - INTERVALO_ULTIMO_USO_MS).toISOString()
  checar(
    await db
      .from('chave_api')
      .update({ ultimo_uso_em: new Date(agora).toISOString() })
      .eq('id', linha.id)
      .or(`ultimo_uso_em.is.null,ultimo_uso_em.lt.${limite}`),
  )
}

export interface RequisicaoIntegracao<P> {
  req: Request
  params: P
  ctx: ContextoIntegracao
}

type Params = Record<string, string>

/** Route handler de integração: valida a chave e o escopo e converte erros no formato único. */
export function rotaIntegracao<P extends Params = Params>(
  escopo: Escopo,
  handler: (r: RequisicaoIntegracao<P>) => Promise<Response>,
) {
  return async (req: Request, segmento: { params: Promise<P> }): Promise<Response> => {
    try {
      const ctx = await exigirChave(req, escopo)
      const params = (await segmento?.params) ?? ({} as P)
      return await handler({ req, params, ctx })
    } catch (e) {
      return respostaErro(e)
    }
  }
}
