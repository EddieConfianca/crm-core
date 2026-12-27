import { camelizar, campos } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { limitesDoDia } from '../datas'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro, exigirSeInformado } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import type { Supabase } from '../supabase'
import {
  booleano,
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  texto,
  textoObrigatorio,
  z,
} from '../validacao'

const RECURSO = 'Atividade'
// Vínculos embutidos (nome do cliente, benefício do atendimento, autor) para as listas das telas.
const COLUNAS = `id, tipo, titulo, descricao, contato_id, negocio_id, data_vencimento, dia_inteiro, concluida,
  concluida_em, resultado, criado_por, criado_em, atualizado_em,
  contato:contato_id(id, nome),
  negocio:negocio_id(id, servico:servico_id(id, nome, cor)),
  autor:criado_por(id, nome)`

const tipo = z.enum(['tarefa', 'lembrete', 'ligacao', 'whatsapp', 'email', 'reuniao', 'outro'])
const resultado = z.enum(['respondeu', 'agendou', 'pediu_preco', 'sem_interesse', 'outro'])
const dataHora = z.iso.datetime({ offset: true })

async function vinculos(
  supabase: Supabase,
  b: { contatoId?: string | null; negocioId?: string | null },
) {
  await exigirSeInformado(supabase, 'contato', b.contatoId, 'Contato', { semDeletados: true })
  await exigirSeInformado(supabase, 'negocio', b.negocioId, 'Negócio', { semDeletados: true })
}

async function buscar(supabase: Supabase, id: string) {
  const linha = checar(await supabase.from('atividade').select(COLUNAS).eq('id', id).maybeSingle())
  if (!linha) throw naoEncontrado(RECURSO)
  return camelizar(linha)
}

const listaSchema = paginacao(
  { dataVencimento: 'data_vencimento', criadoEm: 'criado_em', concluidaEm: 'concluida_em' },
  { orderBy: 'dataVencimento', order: 'asc' },
).extend({
  contatoId: z.uuid().optional(),
  negocioId: z.uuid().optional(),
  tipo: tipo.optional(),
  concluida: booleano.optional(),
  vencimento: z.enum(['hoje', 'atrasadas', 'proximas', 'todas']).default('todas'),
})

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('atividade').select(COLUNAS, { count: 'exact' })
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.negocioId) q = q.eq('negocio_id', p.negocioId)
  if (p.tipo) q = q.eq('tipo', p.tipo)
  if (p.concluida !== undefined) q = q.eq('concluida', p.concluida)

  // Dia no fuso da conta. Atrasadas e próximas são sempre pendentes.
  const { inicio, fim } = limitesDoDia(ctx.conta.fusoHorario)
  if (p.vencimento === 'hoje') q = q.gte('data_vencimento', inicio).lt('data_vencimento', fim)
  if (p.vencimento === 'atrasadas') {
    q = q.lt('data_vencimento', new Date().toISOString()).eq('concluida', false)
  }
  if (p.vencimento === 'proximas') q = q.gte('data_vencimento', fim).eq('concluida', false)

  const r = await q
    .order(p.orderBy, { ascending: p.order === 'asc', nullsFirst: false })
    .range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

export const detalhe = rota<{ id: string }>(async ({ params, ctx }) => {
  return json(await buscar(ctx.supabase, idDaRota(params.id, RECURSO)))
})

const criarSchema = z.strictObject({
  tipo,
  titulo: textoObrigatorio(200),
  descricao: texto().nullish(),
  contatoId: z.uuid().nullish(),
  negocioId: z.uuid().nullish(),
  dataVencimento: dataHora.nullish(),
  // Sem hora: vence no fim do dia (o banco ajusta para 23:59 no fuso da conta).
  diaInteiro: z.boolean().optional(),
})

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  await vinculos(ctx.supabase, b)
  const linha = checar(
    await ctx.supabase
      .from('atividade')
      .insert({
        conta_id: ctx.conta.id,
        tipo: b.tipo,
        titulo: b.titulo,
        descricao: b.descricao ?? null,
        contato_id: b.contatoId ?? null,
        negocio_id: b.negocioId ?? null,
        data_vencimento: b.dataVencimento ?? null,
        dia_inteiro: b.diaInteiro ?? false,
        criado_por: ctx.usuario.id,
      })
      .select(COLUNAS)
      .single(),
  )
  return criado(camelizar(linha))
})

const atualizarSchema = criarSchema.partial()

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  await exigirRegistro(ctx.supabase, 'atividade', id, RECURSO)
  await vinculos(ctx.supabase, b)
  checar(
    await ctx.supabase
      .from('atividade')
      .update(
        campos(
          {
            tipo: 'tipo',
            titulo: 'titulo',
            descricao: 'descricao',
            contatoId: 'contato_id',
            negocioId: 'negocio_id',
            dataVencimento: 'data_vencimento',
            diaInteiro: 'dia_inteiro',
          },
          b,
        ),
      )
      .eq('id', id),
  )
  return json(await buscar(ctx.supabase, id))
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  await exigirRegistro(ctx.supabase, 'atividade', id, RECURSO)
  checar(await ctx.supabase.from('atividade').delete().eq('id', id))
  return semConteudo()
})

const concluirSchema = z.strictObject({
  resultado: resultado.optional(),
  observacao: texto(2000).optional(),
})

export const concluir = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, concluirSchema)
  const atual = await exigirRegistro<{ concluida: boolean; descricao: string | null }>(
    ctx.supabase,
    'atividade',
    id,
    RECURSO,
    'id, concluida, descricao',
  )
  if (atual.concluida) throw new ApiError('CONFLITO', 'Atividade já está concluída.')
  // Sem coluna própria: a observação de conclusão vai para o fim da descrição.
  const descricao = b.observacao
    ? [atual.descricao, `Observação: ${b.observacao}`].filter(Boolean).join('\n\n')
    : atual.descricao
  checar(
    await ctx.supabase
      .from('atividade')
      .update({
        concluida: true,
        concluida_em: new Date().toISOString(),
        resultado: b.resultado ?? null,
        descricao,
      })
      .eq('id', id),
  )
  return json(await buscar(ctx.supabase, id))
})

export const reabrir = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const atual = await exigirRegistro<{ concluida: boolean }>(
    ctx.supabase,
    'atividade',
    id,
    RECURSO,
    'id, concluida',
  )
  if (!atual.concluida) throw new ApiError('CONFLITO', 'Atividade não está concluída.')
  checar(
    await ctx.supabase
      .from('atividade')
      .update({ concluida: false, concluida_em: null, resultado: null })
      .eq('id', id),
  )
  return json(await buscar(ctx.supabase, id))
})
