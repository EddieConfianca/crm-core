import { camelizar, campos } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro, exigirSeInformado } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import type { Supabase } from '../supabase'
import { candidatos, formatarTelefone, normalizarTelefone } from '../telefone'
import {
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  texto,
  textoObrigatorio,
  z,
} from '../validacao'

const RECURSO = 'Contato'
const TELEFONE = 'Telefone'

const COLUNAS_TELEFONE =
  'id, ddd, telefone_normalizado, telefone_original, label, principal, telefone_invalido'
const COLUNAS = `id, nome, email, cargo, origem, origem_detalhe, observacoes, responsavel_id,
  criado_por, criado_em, atualizado_em,
  empresa:empresa_id(id, nome),
  telefones:telefone_contato(${COLUNAS_TELEFONE}),
  negocios:negocio(deletado_em, servico:servico_id(id, nome, cor)),
  atividades:atividade(criado_em)`

// ---------------------------------------------------------------- serialização

interface LinhaTelefone {
  id: string
  ddd: string | null
  telefone_normalizado: string
  telefone_original: string | null
  label: string
  principal: boolean
  telefone_invalido: boolean
}

interface LinhaContato {
  id: string
  telefones: LinhaTelefone[]
  negocios: {
    deletado_em: string | null
    servico: { id: string; nome: string; cor: string } | null
  }[]
  atividades: { criado_em: string }[]
  [k: string]: unknown
}

export function serializarTelefone(t: LinhaTelefone) {
  return {
    id: t.id,
    ddd: t.ddd,
    telefone: t.telefone_normalizado,
    formatado: formatarTelefone(t.ddd, t.telefone_normalizado),
    original: t.telefone_original,
    label: t.label ?? 'celular',
    principal: t.principal,
  }
}

function serializar(l: LinhaContato) {
  const { telefones, negocios, atividades, ...resto } = l
  const servicos = new Map<string, { id: string; nome: string; cor: string }>()
  for (const n of negocios ?? []) {
    if (!n.deletado_em && n.servico) servicos.set(n.servico.id, n.servico)
  }
  const ordenados = [...(telefones ?? [])].sort((a, b) => Number(b.principal) - Number(a.principal))
  const principal = ordenados[0]
  return {
    ...camelizar<Record<string, unknown>>(resto),
    telefonePrincipal: principal ? serializarTelefone(principal) : null,
    telefones: ordenados.map(serializarTelefone),
    servicos: [...servicos.values()],
    ultimaAtividade: atividades?.[0]?.criado_em ?? null,
  }
}

function selecionar(supabase: Supabase, opcoes?: { count: 'exact' }) {
  return supabase
    .from('contato')
    .select(COLUNAS, opcoes)
    .is('deletado_em', null)
    .order('criado_em', { referencedTable: 'atividade', ascending: false })
    .limit(1, { referencedTable: 'atividade' })
}

async function buscar(supabase: Supabase, id: string) {
  const linha = checar(await selecionar(supabase).eq('id', id).maybeSingle()) as LinhaContato | null
  if (!linha) throw naoEncontrado(RECURSO)
  return serializar(linha)
}

async function exigirContato(supabase: Supabase, id: string) {
  await exigirRegistro(supabase, 'contato', id, RECURSO, 'id', { semDeletados: true })
}

// ---------------------------------------------------------------- telefones

const label = z.enum(['celular', 'comercial', 'residencial', 'whatsapp', 'outro'])

/** { ddd, telefone } ou { numero } no formato do WhatsApp (55 + DDD + número). */
const telefoneSchema = z
  .strictObject({
    ddd: z.string().max(6).optional(),
    telefone: z.string().max(40).optional(),
    numero: z.string().max(40).optional(),
    label: label.optional(),
    principal: z.boolean().optional(),
  })
  .refine((t) => t.telefone || t.numero, {
    message: 'Informe telefone (com ddd) ou numero.',
    path: ['telefone'],
  })

type EntradaTelefone = z.output<typeof telefoneSchema>

interface TelefonePronto {
  ddd: string
  telefone_normalizado: string
  telefone_original: string
  label: string
  principal?: boolean
}

function preparar(t: EntradaTelefone, campo: string): TelefonePronto {
  const original = t.numero ?? `${t.ddd ?? ''} ${t.telefone ?? ''}`.trim()
  const n = t.numero ? normalizarTelefone(t.numero) : normalizarTelefone(t.telefone ?? '', t.ddd)
  if (!n.valido || !n.ddd) {
    const motivo = n.motivo ?? 'Telefone inválido'
    throw new ApiError('VALIDACAO', 'Telefone inválido', [{ field: campo, message: motivo }])
  }
  return {
    ddd: n.ddd,
    telefone_normalizado: n.telefone,
    telefone_original: original,
    label: t.label ?? 'celular',
    principal: t.principal,
  }
}

/**
 * 409 se o número (com ou sem o 9º dígito) já está em outro telefone da conta.
 * Também barra repetição dentro da mesma requisição.
 */
async function exigirTelefonesLivres(
  supabase: Supabase,
  telefones: TelefonePronto[],
  ignorarTelefoneId?: string,
) {
  const vistos = new Set<string>()
  for (const t of telefones) {
    const formas = candidatos(t.telefone_normalizado)
    if (formas.some((f) => vistos.has(`${t.ddd}${f}`))) {
      throw new ApiError('CONFLITO', 'Telefone repetido na requisição.')
    }
    vistos.add(`${t.ddd}${t.telefone_normalizado}`)

    let q = supabase
      .from('telefone_contato')
      .select('id, contato_id')
      .eq('ddd', t.ddd)
      .in('telefone_normalizado', formas)
      .limit(1)
    if (ignorarTelefoneId) q = q.neq('id', ignorarTelefoneId)
    const existente = checar(await q) as { id: string; contato_id: string }[]
    if (existente[0]) {
      throw new ApiError('CONFLITO', 'Telefone já existe em outro contato da conta.', [
        {
          field: 'telefone',
          message: `${formatarTelefone(t.ddd, t.telefone_normalizado)} já cadastrado.`,
        },
      ])
    }
  }
}

/** Exatamente um principal: o marcado, ou o primeiro. */
function definirPrincipal(telefones: TelefonePronto[]) {
  const idx = Math.max(
    telefones.findIndex((t) => t.principal),
    0,
  )
  return telefones.map((t, i) => ({ ...t, principal: i === idx }))
}

async function telefonesDo(supabase: Supabase, contatoId: string) {
  return checar(
    await supabase
      .from('telefone_contato')
      .select(COLUNAS_TELEFONE)
      .eq('contato_id', contatoId)
      .order('criado_em', { ascending: true }),
  ) as LinhaTelefone[]
}

async function tornarPrincipal(supabase: Supabase, contatoId: string, telefoneId: string) {
  checar(
    await supabase
      .from('telefone_contato')
      .update({ principal: false })
      .eq('contato_id', contatoId)
      .eq('principal', true)
      .neq('id', telefoneId),
  )
  checar(await supabase.from('telefone_contato').update({ principal: true }).eq('id', telefoneId))
}

// ---------------------------------------------------------------- contatos

const listaSchema = paginacao(
  { nome: 'nome', criadoEm: 'criado_em', atualizadoEm: 'atualizado_em' },
  { orderBy: 'criadoEm', order: 'desc' },
).extend({
  q: z.string().trim().max(100).optional(),
  origem: z.enum(['manual', 'link', 'whatsapp', 'importacao', 'instagram', 'facebook']).optional(),
  empresaId: z.uuid().optional(),
  servicoId: z.uuid().optional(),
  responsavelId: z.uuid().optional(),
})

/** Remove caracteres com significado na sintaxe de filtros do PostgREST. */
const limparBusca = (s: string) => s.replace(/[,()"'\\%*:]/g, ' ').trim()

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  const sb = ctx.supabase
  let q = selecionar(sb, { count: 'exact' })
  if (p.origem) q = q.eq('origem', p.origem)
  if (p.empresaId) q = q.eq('empresa_id', p.empresaId)
  if (p.responsavelId) q = q.eq('responsavel_id', p.responsavelId)

  if (p.servicoId) {
    const negocios = checar(
      await sb
        .from('negocio')
        .select('contato_id')
        .eq('servico_id', p.servicoId)
        .is('deletado_em', null),
    ) as { contato_id: string }[]
    q = q.in('id', [...new Set(negocios.map((n) => n.contato_id))])
  }

  const termo = p.q ? limparBusca(p.q) : ''
  if (termo) {
    // Busca em nome, email, telefone e nome da empresa.
    const ou = [`nome.ilike.%${termo}%`, `email.ilike.%${termo}%`]
    let digitos = termo.replace(/\D/g, '')
    if (digitos.length >= 12 && digitos.startsWith('55')) digitos = digitos.slice(2)
    if (digitos.length >= 4) {
      // Trecho do número, ou DDD + começo do número ("(31) 9777").
      const condicoes = [`telefone_normalizado.like.%${digitos}%`]
      if (digitos.length >= 6) {
        condicoes.push(
          `and(ddd.eq.${digitos.slice(0, 2)},telefone_normalizado.like.${digitos.slice(2)}%)`,
        )
      }
      const tels = checar(
        await sb.from('telefone_contato').select('contato_id').or(condicoes.join(',')).limit(500),
      ) as { contato_id: string }[]
      if (tels.length) ou.push(`id.in.(${[...new Set(tels.map((t) => t.contato_id))].join(',')})`)
    }
    const empresas = checar(
      await sb.from('empresa').select('id').ilike('nome', `%${termo}%`).limit(500),
    ) as { id: string }[]
    if (empresas.length) ou.push(`empresa_id.in.(${empresas.map((e) => e.id).join(',')})`)
    q = q.or(ou.join(','))
  }

  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  const linhas = checar(r) as unknown as LinhaContato[]
  return json(pagina(p, linhas.map(serializar), r.count))
})

export const detalhe = rota<{ id: string }>(async ({ params, ctx }) => {
  return json(await buscar(ctx.supabase, idDaRota(params.id, RECURSO)))
})

const email = z.email().max(200)

const criarSchema = z.strictObject({
  nome: textoObrigatorio(200),
  email: email.nullish(),
  empresaId: z.uuid().nullish(),
  cargo: texto(120).nullish(),
  observacoes: texto().nullish(),
  origem: z.enum(['manual', 'link', 'whatsapp', 'importacao', 'instagram', 'facebook']).optional(),
  origemDetalhe: texto(200).nullish(),
  responsavelId: z.uuid().nullish(),
  telefones: z.array(telefoneSchema).max(20).default([]),
})

async function exigirResponsavel(supabase: Supabase, id: string | null | undefined) {
  if (!id) return
  const u = checar(
    await supabase.from('usuario').select('id').eq('id', id).eq('ativo', true).maybeSingle(),
  )
  if (!u) throw naoEncontrado('Responsável')
}

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  const sb = ctx.supabase
  const telefones = definirPrincipal(b.telefones.map((t, i) => preparar(t, `telefones.${i}`)))
  await exigirSeInformado(sb, 'empresa', b.empresaId, 'Empresa')
  await exigirResponsavel(sb, b.responsavelId)
  await exigirTelefonesLivres(sb, telefones)

  const { id } = checar(
    await sb
      .from('contato')
      .insert({
        conta_id: ctx.conta.id,
        nome: b.nome,
        email: b.email ?? null,
        empresa_id: b.empresaId ?? null,
        cargo: b.cargo ?? null,
        observacoes: b.observacoes ?? null,
        origem: b.origem,
        origem_detalhe: b.origemDetalhe ?? null,
        responsavel_id: b.responsavelId === undefined ? ctx.usuario.id : b.responsavelId,
        criado_por: ctx.usuario.id,
      })
      .select('id')
      .single(),
  ) as { id: string }

  if (telefones.length) {
    const r = await sb
      .from('telefone_contato')
      .insert(telefones.map((t) => ({ ...t, conta_id: ctx.conta.id, contato_id: id })))
    if (r.error) {
      // Sem transação pelo PostgREST: desfaz o contato para não deixar registro pela metade.
      await sb.from('contato').delete().eq('id', id)
      checar(r)
    }
  }
  return criado(await buscar(sb, id))
})

// Telefones têm rotas próprias (/contatos/:id/telefones).
const atualizarSchema = criarSchema.omit({ telefones: true }).partial()

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  const sb = ctx.supabase
  await exigirContato(sb, id)
  await exigirSeInformado(sb, 'empresa', b.empresaId, 'Empresa')
  await exigirResponsavel(sb, b.responsavelId)
  checar(
    await sb
      .from('contato')
      .update(
        campos(
          {
            nome: 'nome',
            email: 'email',
            empresaId: 'empresa_id',
            cargo: 'cargo',
            observacoes: 'observacoes',
            origem: 'origem',
            origemDetalhe: 'origem_detalhe',
            responsavelId: 'responsavel_id',
          },
          b,
        ),
      )
      .eq('id', id),
  )
  return json(await buscar(sb, id))
})

/**
 * Soft delete. Os telefones são apagados (ficam na auditoria) para o número poder
 * voltar como contato novo: o índice único por conta + DDD + número não olha deletado_em.
 */
export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const sb = ctx.supabase
  await exigirContato(sb, id)
  checar(await sb.from('telefone_contato').delete().eq('contato_id', id))
  checar(await sb.from('contato').update({ deletado_em: new Date().toISOString() }).eq('id', id))
  return semConteudo()
})

// ---------------------------------------------------------------- rotas de telefone

export const adicionarTelefone = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const contatoId = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, telefoneSchema)
  const sb = ctx.supabase
  await exigirContato(sb, contatoId)
  const t = preparar(b, 'telefone')
  await exigirTelefonesLivres(sb, [t])
  const primeiro = (await telefonesDo(sb, contatoId)).length === 0
  const { id } = checar(
    await sb
      .from('telefone_contato')
      .insert({ ...t, principal: false, conta_id: ctx.conta.id, contato_id: contatoId })
      .select('id')
      .single(),
  ) as { id: string }
  if (primeiro || t.principal) await tornarPrincipal(sb, contatoId, id)
  return criado((await telefonesDo(sb, contatoId)).map(serializarTelefone))
})

const atualizarTelefoneSchema = z.strictObject({
  ddd: z.string().max(6).optional(),
  telefone: z.string().max(40).optional(),
  numero: z.string().max(40).optional(),
  label: label.optional(),
})

async function exigirTelefone(supabase: Supabase, contatoId: string, telefoneId: string) {
  const t = checar(
    await supabase
      .from('telefone_contato')
      .select(COLUNAS_TELEFONE)
      .eq('id', telefoneId)
      .eq('contato_id', contatoId)
      .maybeSingle(),
  ) as LinhaTelefone | null
  if (!t) throw naoEncontrado(TELEFONE)
  return t
}

export const atualizarTelefone = rota<{ id: string; telefoneId: string }>(
  async ({ req, params, ctx }) => {
    const contatoId = idDaRota(params.id, RECURSO)
    const telefoneId = idDaRota(params.telefoneId, TELEFONE)
    const b = await lerCorpo(req, atualizarTelefoneSchema)
    exigirAlgumCampo(b)
    const sb = ctx.supabase
    await exigirContato(sb, contatoId)
    const atual = await exigirTelefone(sb, contatoId, telefoneId)

    const mudanca: Record<string, unknown> = {}
    if (b.label) mudanca.label = b.label
    if (b.telefone || b.numero) {
      const t = preparar(
        { ddd: b.ddd ?? atual.ddd ?? undefined, telefone: b.telefone, numero: b.numero },
        'telefone',
      )
      await exigirTelefonesLivres(sb, [t], telefoneId)
      Object.assign(mudanca, {
        ddd: t.ddd,
        telefone_normalizado: t.telefone_normalizado,
        telefone_original: t.telefone_original,
        telefone_invalido: false,
      })
    }
    if (Object.keys(mudanca).length) {
      checar(await sb.from('telefone_contato').update(mudanca).eq('id', telefoneId))
    }
    return json(serializarTelefone(await exigirTelefone(sb, contatoId, telefoneId)))
  },
)

export const removerTelefone = rota<{ id: string; telefoneId: string }>(async ({ params, ctx }) => {
  const contatoId = idDaRota(params.id, RECURSO)
  const telefoneId = idDaRota(params.telefoneId, TELEFONE)
  const sb = ctx.supabase
  await exigirContato(sb, contatoId)
  const atual = await exigirTelefone(sb, contatoId, telefoneId)
  checar(await sb.from('telefone_contato').delete().eq('id', telefoneId))
  if (atual.principal) {
    const restante = (await telefonesDo(sb, contatoId))[0]
    if (restante) await tornarPrincipal(sb, contatoId, restante.id)
  }
  return semConteudo()
})

export const definirTelefonePrincipal = rota<{ id: string; telefoneId: string }>(
  async ({ params, ctx }) => {
    const contatoId = idDaRota(params.id, RECURSO)
    const telefoneId = idDaRota(params.telefoneId, TELEFONE)
    const sb = ctx.supabase
    await exigirContato(sb, contatoId)
    await exigirTelefone(sb, contatoId, telefoneId)
    await tornarPrincipal(sb, contatoId, telefoneId)
    return json((await telefonesDo(sb, contatoId)).map(serializarTelefone))
  },
)
