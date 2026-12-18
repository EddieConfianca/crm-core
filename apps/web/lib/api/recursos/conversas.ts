import { camelizar } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { checar, json } from '../resposta'
import { rota } from '../rota'
import type { Contexto } from '../contexto'
import { booleano, idDaRota, lerCorpo, lerQuery, texto, textoObrigatorio, z } from '../validacao'
import { lerConfigBot, metaConfigurada } from '../../bot/config'
import { destinoDa, enviarPara } from '../../bot/bot'
import { clienteEvolution } from '../../bot/evolution'
import { clienteMeta, JANELA_HUMANO_MS, JANELA_MS } from '../../bot/meta'
import { preencherTexto } from '../../atendimento/textos'
import { LEMBRETES_PADRAO, proximoEm, type Lembrete } from '../../atendimento/follow-up'

// Caixa de conversas do módulo Atendimento (E10, passo 6), para o usuário logado e sob RLS.
// Rotas próprias do módulo (CLAUDE.md, regra 3): /atendimento/conversas. Lista pela view
// conversa_resumo (security_invoker); mensagens e triagem direto nas tabelas.

const RECURSO = 'Conversa'
const COLUNAS_RESUMO =
  'id, contato_id, numero_whatsapp, status, assumida_por, assumida_em, encerrada_em, criado_em, atualizado_em, contato_nome, assumida_por_nome, ultima_conteudo, ultima_tipo, ultima_autor, ultima_em, triagem_id, triagem_roteiro, triagem_etapa, triagem_desfecho, canal, ultima_do_cliente_em, reuniao_em'
const COLUNAS_TRIAGEM =
  'id, roteiro, versao_regras, etapa_atual, campos, desfecho, motivo_desfecho, concluida_em, negocio_id, servico_id, criado_em, atualizado_em, servico:servico_id(id, nome, cor)'

/** O módulo precisa estar ativo na conta (conta_modulo, leitura liberada para a conta). */
export async function exigirModulo(ctx: Contexto): Promise<void> {
  const modulo = checar(
    await ctx.supabase
      .from('conta_modulo')
      .select('id')
      .eq('modulo', 'atendimento')
      .eq('ativo', true)
      .maybeSingle(),
  )
  if (!modulo)
    throw new ApiError('SEM_PERMISSAO', 'O módulo Atendimento não está ativo nesta conta.')
}

async function resumo(ctx: Contexto, id: string) {
  const linha = checar(
    await ctx.supabase.from('conversa_resumo').select(COLUNAS_RESUMO).eq('id', id).maybeSingle(),
  )
  if (!linha) throw naoEncontrado(RECURSO)
  return linha as { status: string; assumida_por: string | null; contato_id: string }
}

const listaSchema = paginacao(
  { ultimaEm: 'ultima_em', criadoEm: 'criado_em' },
  { orderBy: 'ultimaEm', order: 'desc' },
).extend({
  status: z.enum(['bot', 'humano', 'encerrada']).optional(),
  canal: z.enum(['whatsapp', 'instagram', 'facebook']).optional(),
  contatoId: z.uuid().optional(),
  /** false: ninguém assumiu ainda (o contador "precisa de humano" usa status=humano&assumida=false). */
  assumida: booleano.optional(),
  busca: texto(100).optional(),
})

export const listar = rota(async ({ req, ctx }) => {
  await exigirModulo(ctx)
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('conversa_resumo').select(COLUNAS_RESUMO, { count: 'exact' })
  if (p.status) q = q.eq('status', p.status)
  if (p.canal) q = q.eq('canal', p.canal)
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.assumida !== undefined)
    q = p.assumida ? q.not('assumida_por', 'is', null) : q.is('assumida_por', null)
  if (p.busca) q = q.ilike('contato_nome', `%${p.busca.replace(/[%_\\]/g, '\\$&')}%`)
  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

/**
 * GET /atendimento/conversas/contagem: por rede, quantas conversas abertas esperam resposta
 * (a última mensagem é do cliente). Números do seletor de rede.
 */
export const contagem = rota(async ({ ctx }) => {
  await exigirModulo(ctx)
  const canais = ['whatsapp', 'instagram', 'facebook'] as const
  const contagens = await Promise.all(
    canais.map(async (canal) => {
      const r = await ctx.supabase
        .from('conversa_resumo')
        .select('id', { count: 'exact', head: true })
        .eq('canal', canal)
        .neq('status', 'encerrada')
        .eq('ultima_autor', 'cliente')
      checar(r)
      return [canal, r.count ?? 0] as const
    }),
  )
  return json({ aguardando: Object.fromEntries(contagens) })
})

export const obter = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const conversa = await resumo(ctx, id)
  const [triagem, consentimento, followUp] = await Promise.all([
    ctx.supabase
      .from('triagem')
      .select(COLUNAS_TRIAGEM)
      .eq('conversa_id', id)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ctx.supabase
      .from('consentimento')
      .select('id, finalidade, versao_texto, aceito_em, revogado_em')
      .eq('conversa_id', id)
      .order('aceito_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ctx.supabase
      .from('follow_up')
      .select('id, enviados, proximo_em, lembretes, criado_em')
      .eq('conversa_id', id)
      .eq('status', 'ativo')
      .maybeSingle(),
  ])
  return json(
    camelizar({
      ...conversa,
      triagem: checar(triagem),
      consentimento: checar(consentimento),
      followUp: (() => {
        const f = checar(followUp) as {
          enviados: number
          proximo_em: string
          lembretes: Lembrete[]
        } | null
        return f
          ? { enviados: f.enviados, total: f.lembretes.length, proximo_em: f.proximo_em }
          : null
      })(),
    }),
  )
})

const mensagensSchema = paginacao({ criadoEm: 'criado_em' }, { orderBy: 'criadoEm', order: 'desc' })

export const mensagens = rota<{ id: string }>(async ({ req, params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const p = lerQuery(req, mensagensSchema)
  await resumo(ctx, id)
  const r = await ctx.supabase
    .from('mensagem')
    .select('id, autor, tipo, conteudo, midia_caminho, autor_usuario_id, criado_em', {
      count: 'exact',
    })
    .eq('conversa_id', id)
    .order(p.orderBy, { ascending: p.order === 'asc' })
    .order('id', { ascending: p.order === 'asc' })
    .range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

/**
 * POST /atendimento/conversas/:id/assumir: a pessoa logada assume; o bot para de responder
 * (status `humano`). Já assumida por ela: 200 sem mudar nada. Assumida por outra pessoa ou
 * encerrada: 409. A troca é condicional no UPDATE, então duas pessoas ao mesmo tempo não
 * assumem as duas. Auditoria pelo trigger de conversa.
 */
export const assumir = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const atual = await resumo(ctx, id)
  const eu = ctx.usuario.id
  if (atual.status === 'humano' && atual.assumida_por === eu) return json(camelizar(atual))
  if (atual.status === 'encerrada') throw new ApiError('CONFLITO', 'Esta conversa está encerrada.')

  const linha = checar(
    await ctx.supabase
      .from('conversa')
      .update({ status: 'humano', assumida_por: eu, assumida_em: new Date().toISOString() })
      .eq('id', id)
      .neq('status', 'encerrada')
      .or(`assumida_por.is.null,assumida_por.eq.${eu}`)
      .select('id')
      .maybeSingle(),
  )
  if (!linha) throw new ApiError('CONFLITO', 'Outra pessoa já assumiu esta conversa.')
  // Lembretes do bot param quando alguém assume.
  checar(
    await ctx.supabase
      .from('follow_up')
      .update({ status: 'cancelado' })
      .eq('conversa_id', id)
      .eq('status', 'ativo'),
  )
  const saudacao = await saudacaoAoAssumir(ctx, id)
  return json({ ...camelizar<Record<string, unknown>>(await resumo(ctx, id)), saudacao })
})

export type ModoAtendimento = 'manual' | 'autonomo'

/** Modo da pessoa logada (sem linha = manual). */
export async function modoDe(ctx: Contexto): Promise<ModoAtendimento> {
  const p = checar(
    await ctx.supabase
      .from('preferencia_atendimento')
      .select('modo')
      .eq('usuario_id', ctx.usuario.id)
      .maybeSingle(),
  ) as { modo: ModoAtendimento } | null
  return p?.modo ?? 'manual'
}

/** Nome do escritório para o marcador {escritorio}: o do canal do WhatsApp ou o da conta. */
async function nomeEscritorio(ctx: Contexto): Promise<string> {
  const c = checar(
    await ctx.supabase.from('canal_whatsapp').select('nome_escritorio').limit(1).maybeSingle(),
  ) as { nome_escritorio: string | null } | null
  return c?.nome_escritorio || ctx.conta.nome
}

/**
 * Saudação de quem acabou de assumir (texto padrão marcado como saudação), com os marcadores
 * preenchidos. Modo autônomo: já envia. Modo manual: volta o texto para a tela pôr no campo.
 */
async function saudacaoAoAssumir(ctx: Contexto, id: string) {
  const texto = checar(
    await ctx.supabase
      .from('texto_padrao')
      .select('texto')
      .eq('usuario_id', ctx.usuario.id)
      .eq('saudacao', true)
      .maybeSingle(),
  ) as { texto: string } | null
  if (!texto) return null
  const [modo, escritorio, conv] = await Promise.all([
    modoDe(ctx),
    nomeEscritorio(ctx),
    resumo(ctx, id) as Promise<{ contato_nome?: string }>,
  ])
  const preenchido = preencherTexto(texto.texto, {
    nome: conv.contato_nome ?? '',
    meuNome: ctx.usuario.nome,
    escritorio,
  })
  if (modo === 'manual') return { modo, texto: preenchido, enviada: false }
  try {
    await enviarDaEquipe(ctx, id, preenchido)
    return { modo, texto: preenchido, enviada: true }
  } catch (e) {
    return { modo, texto: preenchido, enviada: false, erro: (e as Error).message }
  }
}

const respostaSchema = z.object({ texto: textoObrigatorio(4000) })

/**
 * POST /atendimento/conversas/:id/mensagens: a equipe responde pelo CRM, pela rede de onde a
 * pessoa escreveu (WhatsApp pela Evolution; Instagram e Facebook pela Meta). Precisa assumir a
 * conversa: se ninguém assumiu, quem responde assume; com o bot ainda atendendo ou com outra
 * pessoa na conversa, 409. Instagram e Facebook: até 24 h da última mensagem do cliente
 * responde normal; até 7 dias, com a marcação de atendente humano; depois disso, 422.
 */
/**
 * Manda uma mensagem da equipe pela rede da conversa e grava. Regras de quem pode e da janela da
 * Meta (ver `responder`). Usada na resposta e na saudação automática ao assumir.
 */
async function enviarDaEquipe(ctx: Contexto, id: string, conteudo: string) {
  const conv = checar(
    await ctx.supabase
      .from('conversa')
      .select('id, status, assumida_por, canal, numero_whatsapp, id_rede')
      .eq('id', id)
      .maybeSingle(),
  ) as {
    status: string
    assumida_por: string | null
    canal: 'whatsapp' | 'instagram' | 'facebook'
    numero_whatsapp: string | null
    id_rede: string | null
  } | null
  if (!conv) throw naoEncontrado(RECURSO)
  const eu = ctx.usuario.id
  if (conv.status === 'encerrada') throw new ApiError('CONFLITO', 'Esta conversa está encerrada.')
  if (conv.status === 'bot')
    throw new ApiError(
      'CONFLITO',
      'A Deyzi ainda está atendendo. Assuma a conversa para responder.',
    )
  if (conv.assumida_por && conv.assumida_por !== eu)
    throw new ApiError('CONFLITO', 'Outra pessoa assumiu esta conversa.')

  let foraDaJanela = false
  if (conv.canal !== 'whatsapp') {
    const ultima = checar(
      await ctx.supabase
        .from('mensagem')
        .select('criado_em')
        .eq('conversa_id', id)
        .eq('autor', 'cliente')
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ) as { criado_em: string } | null
    const idade = ultima ? Date.now() - new Date(ultima.criado_em).getTime() : Infinity
    if (idade > JANELA_HUMANO_MS)
      throw new ApiError(
        'REGRA_NEGOCIO',
        'Passaram mais de 7 dias da última mensagem da pessoa. A Meta só deixa responder depois que ela escrever de novo.',
      )
    foraDaJanela = idade > JANELA_MS
  }

  if (!conv.assumida_por) {
    checar(
      await ctx.supabase
        .from('conversa')
        .update({ assumida_por: eu, assumida_em: new Date().toISOString() })
        .eq('id', id)
        .is('assumida_por', null),
    )
  }

  const config = lerConfigBot()
  let idExterno: string | null
  try {
    idExterno = await enviarPara(
      {
        evolution: clienteEvolution(config),
        meta: metaConfigurada(config.meta) ? clienteMeta(config.meta) : null,
      },
      destinoDa(conv),
      conteudo,
      { humanoForaDaJanela: foraDaJanela, semDigitando: true },
    )
  } catch (e) {
    throw new ApiError('ERRO_INTERNO', `Não deu para enviar: ${(e as Error).message}`)
  }

  const linha = checar(
    await ctx.supabase
      .from('mensagem')
      .insert({
        conta_id: ctx.conta.id,
        conversa_id: id,
        autor: 'humano',
        autor_usuario_id: eu,
        tipo: 'texto',
        conteudo,
        id_externo: idExterno ?? `crm-${crypto.randomUUID()}`,
      })
      .select('id, autor, tipo, conteudo, midia_caminho, autor_usuario_id, criado_em')
      .single(),
  )
  return linha
}

export const responder = rota<{ id: string }>(async ({ req, params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const { texto: conteudo } = await lerCorpo(req, respostaSchema)
  const linha = await enviarDaEquipe(ctx, id, conteudo)
  return json(camelizar(linha), 201)
})

/** Lembretes do funil do atendimento desta conversa (sem configuração: o padrão). */
async function lembretesDaConversa(ctx: Contexto, id: string): Promise<Lembrete[] | null> {
  const t = checar(
    await ctx.supabase
      .from('triagem')
      .select('negocio:negocio_id(pipeline_id)')
      .eq('conversa_id', id)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ) as { negocio: { pipeline_id: string } | null } | null
  const pipelineId = t?.negocio?.pipeline_id
  if (!pipelineId) return LEMBRETES_PADRAO
  const cfg = checar(
    await ctx.supabase
      .from('follow_up_funil')
      .select('ativo, lembretes')
      .eq('pipeline_id', pipelineId)
      .maybeSingle(),
  ) as { ativo: boolean; lembretes: Lembrete[] } | null
  if (!cfg) return LEMBRETES_PADRAO
  return cfg.ativo ? cfg.lembretes : null
}

/**
 * POST /atendimento/conversas/:id/devolver: a equipe devolve a conversa ao bot. Com lembretes
 * no funil, a Deyzi manda o 1º depois do intervalo se a pessoa não responder (follow-up).
 * Só quem assumiu (ou admin).
 */
export const devolver = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const atual = await resumo(ctx, id)
  if (atual.status !== 'humano') {
    throw new ApiError('CONFLITO', 'Só dá para devolver ao bot uma conversa com a equipe.')
  }
  const admin = ctx.usuario.papel === 'dono' || ctx.usuario.papel === 'admin'
  if (atual.assumida_por && atual.assumida_por !== ctx.usuario.id && !admin) {
    throw new ApiError('SEM_PERMISSAO', 'Só quem assumiu a conversa pode devolver ao bot.')
  }
  const lembretes = await lembretesDaConversa(ctx, id)
  checar(
    await ctx.supabase
      .from('conversa')
      .update({ status: 'bot', assumida_por: null, assumida_em: null })
      .eq('id', id)
      .eq('status', 'humano'),
  )
  checar(
    await ctx.supabase
      .from('follow_up')
      .update({ status: 'cancelado' })
      .eq('conversa_id', id)
      .eq('status', 'ativo'),
  )
  let followUp = null
  if (lembretes) {
    const agora = new Date()
    followUp = checar(
      await ctx.supabase
        .from('follow_up')
        .insert({
          conta_id: ctx.conta.id,
          conversa_id: id,
          devolvido_por: ctx.usuario.id,
          lembretes,
          proximo_em: proximoEm(lembretes, 0, agora).toISOString(),
        })
        .select('id, enviados, proximo_em')
        .single(),
    )
  }
  return json({
    ...camelizar<Record<string, unknown>>(await resumo(ctx, id)),
    followUp: followUp ? camelizar(followUp) : null,
  })
})
