import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'
import { gerarChaveApi } from '@/lib/api/chave-api'

// Supabase local (padrões do `supabase start`; no CI vêm de `supabase status`).
// A chave anon de demonstração é pública.
process.env.SUPABASE_URL ??= 'http://127.0.0.1:54321'
process.env.SUPABASE_ANON_KEY ??=
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
// Chave service_role de demonstração do Supabase local (pública), usada pelas rotas de integração.
process.env.SUPABASE_SERVICE_ROLE_KEY ??=
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

/** Conexão direta (fora da RLS) só para conferir auditoria/eventos e limpar. */
export const sql = postgres(DATABASE_URL, { max: 2, onnotice: () => {} })

export interface Usuario {
  id: string
  token: string
  contaId: string
  email: string
}

const criados: string[] = []

/** Cadastro real pelo Auth (o trigger de signup cria conta, dono, pipeline e etapas). */
export async function cadastrar(nome: string): Promise<Usuario> {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const s = randomUUID().slice(0, 8)
  const email = `${nome}-${s}@teste.local`
  const { data, error } = await client.auth.signUp({
    email,
    password: 'senha123456',
    options: { data: { nome, nome_empresa: `API ${nome} ${s}` } },
  })
  if (error) throw error
  if (!data.session || !data.user) throw new Error('signup sem sessão')
  criados.push(data.user.id)
  const [u] = await sql<
    { conta_id: string }[]
  >`select conta_id from usuario where id = ${data.user.id}`
  return { id: data.user.id, token: data.session.access_token, contaId: u!.conta_id, email }
}

/** Cadastra e move o usuário para a conta de `dono` com o papel indicado. */
export async function membroDe(
  dono: Usuario,
  nome: string,
  papel: 'admin' | 'membro' = 'membro',
): Promise<Usuario> {
  const u = await cadastrar(nome)
  await sql`update usuario set conta_id = ${dono.contaId}, papel = ${papel} where id = ${u.id}`
  await sql`delete from conta where id = ${u.contaId}`
  return { ...u, contaId: dono.contaId }
}

export async function limpar(): Promise<void> {
  if (criados.length) {
    await sql`delete from conta where id in (select conta_id from usuario where id in ${sql(criados)})`
    await sql`delete from auth.users where id in ${sql(criados)}`
    criados.length = 0
  }
  await sql.end()
}

// params como `never`: aceita handlers de qualquer rota (com ou sem segmentos dinâmicos).
type Handler = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Resposta<T = any> {
  status: number
  body: T
}

/** Chama o route handler como o Next chamaria. */
export async function chamar(
  handler: Handler,
  opcoes: {
    token?: string | null
    body?: unknown
    params?: Record<string, string>
    query?: Record<string, string | number | boolean>
    method?: string
    rawBody?: string
    headers?: Record<string, string>
  } = {},
): Promise<Resposta> {
  const url = new URL('http://localhost/api/v1/teste')
  for (const [k, v] of Object.entries(opcoes.query ?? {})) url.searchParams.set(k, String(v))
  const headers = new Headers({ 'content-type': 'application/json' })
  if (opcoes.token) headers.set('authorization', `Bearer ${opcoes.token}`)
  for (const [k, v] of Object.entries(opcoes.headers ?? {})) headers.set(k, v)
  const temCorpo = opcoes.body !== undefined || opcoes.rawBody !== undefined
  const req = new Request(url, {
    method: opcoes.method ?? (temCorpo ? 'POST' : 'GET'),
    headers,
    body: opcoes.rawBody ?? (opcoes.body !== undefined ? JSON.stringify(opcoes.body) : undefined),
  })
  const res = await handler(req, { params: Promise.resolve(opcoes.params ?? {}) as Promise<never> })
  const texto = await res.text()
  return { status: res.status, body: texto ? JSON.parse(texto) : null }
}

export async function pipelinePadrao(u: Usuario) {
  const [p] = await sql<{ id: string }[]>`
    select id from pipeline where conta_id = ${u.contaId} and padrao limit 1
  `
  const etapas = await sql<{ id: string; tipo: string; nome: string }[]>`
    select id, tipo, nome from etapa where pipeline_id = ${p!.id} order by ordem
  `
  return { id: p!.id, etapas }
}

export async function auditoriaDe(entidadeId: string) {
  return sql<{ acao: string; campo: string | null; usuario_id: string | null; entidade: string }[]>`
    select acao, campo, usuario_id, entidade from registro_auditoria
    where entidade_id = ${entidadeId} order by criado_em, campo nulls first
  `
}

export async function eventosDe(negocioId: string) {
  return sql<{ tipo: string; payload: Record<string, unknown> }[]>`
    select tipo, payload from evento where payload->>'negocioId' = ${negocioId}
    order by criado_em, tipo
  `
}

export interface Integracao {
  chave: string
  chaveId: string
  botId: string
  instancia: string
}

/**
 * Prepara a conta de `u` para a integração do Atendimento: usuário de sistema "Bot",
 * módulo atendimento ativo, canal de WhatsApp e chave de API (escopo `atendimento`).
 */
export async function integracaoDe(
  u: Usuario,
  opcoes: { escopos?: string[]; modulo?: boolean; bot?: boolean } = {},
): Promise<Integracao> {
  const s = randomUUID().slice(0, 8)
  let botId: string | null = null
  if (opcoes.bot !== false) {
    botId = randomUUID()
    await sql`
      insert into usuario (id, conta_id, nome, email, papel)
      values (${botId}, ${u.contaId}, 'Bot', ${`bot-${s}@sistema.local`}, 'membro')
    `
  }
  if (opcoes.modulo !== false) {
    await sql`
      insert into conta_modulo (conta_id, modulo) values (${u.contaId}, 'atendimento')
      on conflict (conta_id, modulo) do update set ativo = true
    `
  }
  const instancia = `instancia-${s}`
  await sql`
    insert into canal_whatsapp (conta_id, instancia, numero, conector)
    values (${u.contaId}, ${instancia}, '5596900000000', 'evolution_baileys')
  `
  const { chave, prefixo, hash } = gerarChaveApi()
  const [c] = await sql<{ id: string }[]>`
    insert into chave_api (conta_id, nome, prefixo, hash, escopos, usuario_sistema_id, criado_por)
    values (${u.contaId}, 'n8n teste', ${prefixo}, ${hash}, ${opcoes.escopos ?? ['atendimento']},
      ${botId}, ${u.id})
    returning id
  `
  return { chave, chaveId: c!.id, botId: botId ?? '', instancia }
}
