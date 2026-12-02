import { randomUUID } from 'node:crypto'
import postgres from 'postgres'

// Conexão como postgres (fora da RLS) para montar fixtures e conferir resultados.
// Os testes de RLS trocam para a role authenticated dentro de uma transação.
export const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

export type Sql = postgres.Sql
export type Tx = postgres.TransactionSql

export function conectar(): Sql {
  return postgres(DATABASE_URL, { max: 4, onnotice: () => {} })
}

class Rollback extends Error {}

/**
 * Roda `fn` como o usuário `uid` (role authenticated + claims do JWT), numa transação
 * que sempre é desfeita. Nada do que o teste fizer fica no banco.
 */
export async function comoUsuario<T>(
  sql: Sql,
  uid: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  let resultado: T | undefined
  try {
    await sql.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: uid, role: 'authenticated' })}, true)`
      await tx`set local role authenticated`
      resultado = await fn(tx)
      throw new Rollback()
    })
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro
  }
  return resultado as T
}

/** Executa `fn` num savepoint e devolve o erro do Postgres (ou null se não houve). */
export async function erroDe(
  tx: Tx,
  fn: (tx: Tx) => Promise<unknown>,
): Promise<postgres.PostgresError | null> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp)
    })
    return null
  } catch (erro) {
    if (erro instanceof postgres.PostgresError) return erro
    throw erro
  }
}

/** Código de erro de violação de RLS / privilégio insuficiente. */
export const SEM_PERMISSAO = '42501'

/** Cria usuário em auth.users; o trigger de signup cria conta, dono, pipeline e captura. */
export async function criarUsuarioAuth(
  sql: Sql,
  email: string,
  meta: { nome?: string; nome_empresa?: string } = {},
): Promise<string> {
  const id = randomUUID()
  await sql`
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
    values (
      ${id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      ${email}, ${sql.json(meta)}, now(), now()
    )
  `
  return id
}

export interface Fixture {
  sufixo: string
  contaA: string
  contaB: string
  donoA: string
  adminA: string
  membroA: string
  donoB: string
  pipelineA: string
  etapaA: string
  pipelineB: string
  etapaB: string
}

/**
 * Duas contas isoladas. Conta A: dono, admin e membro. Conta B: só dono.
 * Admin e membro entram pelo signup (que cria conta própria) e são movidos para A.
 */
export async function criarFixture(sql: Sql): Promise<Fixture> {
  const sufixo = randomUUID().slice(0, 8)
  const email = (nome: string) => `${nome}-${sufixo}@teste.local`

  const donoA = await criarUsuarioAuth(sql, email('dono-a'), {
    nome: 'Dono A',
    nome_empresa: `RLS A ${sufixo}`,
  })
  const donoB = await criarUsuarioAuth(sql, email('dono-b'), {
    nome: 'Dono B',
    nome_empresa: `RLS B ${sufixo}`,
  })
  const adminA = await criarUsuarioAuth(sql, email('admin-a'), { nome: 'Admin A' })
  const membroA = await criarUsuarioAuth(sql, email('membro-a'), { nome: 'Membro A' })

  const contaDe = async (uid: string) => {
    const [u] = await sql<{ conta_id: string }[]>`select conta_id from usuario where id = ${uid}`
    return u!.conta_id
  }
  const contaA = await contaDe(donoA)
  const contaB = await contaDe(donoB)

  for (const [uid, papel] of [
    [adminA, 'admin'],
    [membroA, 'membro'],
  ] as const) {
    const contaPropria = await contaDe(uid)
    await sql`update usuario set conta_id = ${contaA}, papel = ${papel} where id = ${uid}`
    await sql`delete from conta where id = ${contaPropria}`
  }

  const pipelineEtapa = async (contaId: string) => {
    const [linha] = await sql<{ pipeline_id: string; etapa_id: string }[]>`
      select pipeline_id, etapa_id from configuracao_captura where conta_id = ${contaId}
    `
    return linha!
  }
  const pa = await pipelineEtapa(contaA)
  const pb = await pipelineEtapa(contaB)

  return {
    sufixo,
    contaA,
    contaB,
    donoA,
    adminA,
    membroA,
    donoB,
    pipelineA: pa.pipeline_id,
    etapaA: pa.etapa_id,
    pipelineB: pb.pipeline_id,
    etapaB: pb.etapa_id,
  }
}

export async function removerFixture(sql: Sql, f: Fixture): Promise<void> {
  await sql`delete from conta where id in (${f.contaA}, ${f.contaB})`
  await sql`delete from auth.users where id in (${f.donoA}, ${f.adminA}, ${f.membroA}, ${f.donoB})`
}

type Linha = Record<string, unknown>

/**
 * Linha mínima válida de cada tabela de conta, já ligada às entidades da conta indicada.
 * Valores únicos a cada chamada (pode inserir várias vezes).
 */
export async function novaLinha(
  sql: Sql | Tx,
  f: Fixture,
  tabela: string,
  conta: 'A' | 'B',
): Promise<Linha> {
  const contaId = conta === 'A' ? f.contaA : f.contaB
  const pipelineId = conta === 'A' ? f.pipelineA : f.pipelineB
  const etapaId = conta === 'A' ? f.etapaA : f.etapaB
  const usuarioId = conta === 'A' ? f.donoA : f.donoB
  const u = randomUUID()

  const contatoDaConta = async () => {
    const [c] = await sql<{ id: string }[]>`
      select id from contato where conta_id = ${contaId} order by criado_em limit 1
    `
    if (c) return c.id
    const [novo] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome) values (${contaId}, 'Contato base') returning id
    `
    return novo!.id
  }
  const campoDaConta = async () => {
    const [c] = await sql<{ id: string }[]>`
      select id from campo_personalizado where conta_id = ${contaId} limit 1
    `
    if (c) return c.id
    const [novo] = await sql<{ id: string }[]>`
      insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo)
      values (${contaId}, 'contato', 'base', 'Base', 'texto') returning id
    `
    return novo!.id
  }
  const automacaoDaConta = async () => {
    const [a] = await sql<
      { id: string }[]
    >`select id from automacao where conta_id = ${contaId} limit 1`
    if (a) return a.id
    const [nova] = await sql<{ id: string }[]>`
      insert into automacao (conta_id, nome, gatilho) values (${contaId}, 'Base', 'contato.criado') returning id
    `
    return nova!.id
  }

  switch (tabela) {
    case 'empresa':
      return { conta_id: contaId, nome: `Empresa ${u}` }
    case 'contato':
      return { conta_id: contaId, nome: `Contato ${u}` }
    case 'telefone_contato':
      return {
        conta_id: contaId,
        contato_id: await contatoDaConta(),
        ddd: '11',
        telefone_normalizado: u.replace(/\D/g, '').slice(0, 9).padEnd(9, '0'),
      }
    case 'servico':
      return { conta_id: contaId, nome: `Serviço ${u}` }
    case 'pipeline':
      return { conta_id: contaId, nome: `Pipeline ${u}` }
    case 'etapa':
      return { pipeline_id: pipelineId, nome: `Etapa ${u}`, ordem: 99 }
    case 'negocio':
      return {
        conta_id: contaId,
        contato_id: await contatoDaConta(),
        pipeline_id: pipelineId,
        etapa_id: etapaId,
      }
    case 'atividade':
      return { conta_id: contaId, tipo: 'tarefa', titulo: `Tarefa ${u}` }
    case 'nota':
      return { conta_id: contaId, conteudo: `Nota ${u}` }
    case 'anexo':
      return {
        conta_id: contaId,
        nome: 'a.pdf',
        url: `https://arquivos.local/${u}`,
        tipo_mime: 'application/pdf',
        tamanho_bytes: 10,
      }
    case 'campo_personalizado':
      return {
        conta_id: contaId,
        entidade: 'contato',
        nome_interno: `c_${u}`,
        label: 'Campo',
        tipo: 'texto',
      }
    case 'valor_campo_personalizado':
      return { conta_id: contaId, campo_id: await campoDaConta(), entidade_id: u, valor: 'x' }
    case 'evento':
      return { conta_id: contaId, tipo: 'teste', payload: sql.json({ u }) }
    case 'automacao':
      return { conta_id: contaId, nome: `Automação ${u}`, gatilho: 'contato.criado' }
    case 'execucao_automacao':
      return { conta_id: contaId, automacao_id: await automacaoDaConta(), evento: sql.json({ u }) }
    case 'importacao':
      return { conta_id: contaId, usuario_id: usuarioId, nome_arquivo: `${u}.csv` }
    case 'exportacao':
      return { conta_id: contaId, usuario_id: usuarioId, entidade: 'contato', formato: 'csv' }
    case 'registro_auditoria':
      return {
        conta_id: contaId,
        usuario_id: usuarioId,
        entidade: 'contato',
        entidade_id: u,
        acao: 'criar',
      }
    case 'configuracao_label':
      return { conta_id: contaId, chave: `chave_${u}`, valor: 'Valor' }
    case 'configuracao_captura':
      // Única por conta: a linha já criada no signup serve para select/update/delete.
      return { conta_id: contaId }
    case 'integracao_google_agenda':
      return {
        conta_id: contaId,
        usuario_id: usuarioId,
        refresh_token_criptografado: `cifrado-${u}`,
      }
    case 'chave_api':
      return {
        conta_id: contaId,
        nome: 'n8n',
        prefixo: u.slice(0, 8),
        hash: `hash-${u}`,
        escopos: ['atendimento:escrever'],
      }
    case 'convite':
      return {
        conta_id: contaId,
        email: `convidado-${u}@teste.local`,
        token: u,
        expira_em: new Date(Date.now() + 86_400_000),
      }
    default:
      throw new Error(`novaLinha: tabela sem fábrica: ${tabela}`)
  }
}

/** Insere como postgres (fora da RLS) e devolve o id. */
export async function inserir(sql: Sql | Tx, tabela: string, linha: Linha): Promise<string> {
  const [r] = await sql<{ id: string }[]>`insert into ${sql(tabela)} ${sql(linha)} returning id`
  return r!.id
}
