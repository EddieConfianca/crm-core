// Rotas de integração do módulo Atendimento (docs/alinhamento.md, "Rotas de integração").
// Chamadas pelo n8n com chave de API (escopo `atendimento`). Rodam com service_role:
// TODA leitura filtra `contaId` da chave, e toda gravação passa pelas funções
// integracao_atendimento_* (supabase/migrations/*_integracao_atendimento.sql), que gravam numa
// transação e assinam como o usuário de sistema "Bot" da chave.
import { ApiError } from '../erros'
import { rotaIntegracao } from '../integracao'
import { checar, criado, json } from '../resposta'
import { formatarTelefone, normalizarTelefone } from '../telefone'
import {
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  texto,
  textoObrigatorio,
  z,
} from '../validacao'

const soDigitos = (s: string) => s.replace(/\D/g, '')

function telefoneValido(numero: string, campo = 'numero') {
  const t = normalizarTelefone(numero)
  if (!t.valido || !t.ddd) {
    const message = t.motivo ?? 'Telefone inválido'
    throw new ApiError('VALIDACAO', message, [{ field: campo, message }])
  }
  return { ddd: t.ddd, telefone: t.telefone }
}

// Regra 6 do CLAUDE.md: CPF e dados de saúde nunca em campo aberto (vão para dado_sensivel).
// Termos longos valem em qualquer parte da chave (cpfMae, laudoMedico); siglas curtas só
// sozinhas ou com número (rg, cid10), para não pegar `cidade` ou `cargo`.
const SENSIVEIS = /cpf|diagnostic|laudo|doenca|saude|^(rg|cid)\d*$/

const chaveNormalizada = (k: string) =>
  k
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

function exigirSemDadoSensivel(valor: unknown, caminho: string): void {
  if (!valor || typeof valor !== 'object') return
  for (const [k, v] of Object.entries(valor)) {
    const campo = `${caminho}.${k}`
    if (SENSIVEIS.test(chaveNormalizada(k))) {
      throw new ApiError('VALIDACAO', 'Dado sensível não pode ser gravado em campo aberto.', [
        { field: campo, message: 'CPF e dados de saúde ficam em dado_sensivel, cifrados.' },
      ])
    }
    exigirSemDadoSensivel(v, campo)
  }
}

// ------------------------------------------------- GET /contato?numero=

export const buscarContato = rotaIntegracao('atendimento', async ({ req, ctx }) => {
  const { numero } = lerQuery(req, z.strictObject({ numero: textoObrigatorio(40) }))
  telefoneValido(numero)
  const { db, contaId } = ctx

  const contatoId = checar(
    await db.rpc('buscar_contato_por_numero', { p_conta_id: contaId, p_numero: numero }),
  ) as string | null
  if (!contatoId) return json({ existe: false, contato: null, conversa: null })

  const [contato, conversa] = await Promise.all([
    db.from('contato').select('id, nome').eq('id', contatoId).eq('conta_id', contaId).maybeSingle(),
    db
      .from('conversa')
      .select('id, status')
      .eq('contato_id', contatoId)
      .eq('conta_id', contaId)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  return json({ existe: true, contato: checar(contato), conversa: checar(conversa) })
})

// ------------------------------------------------- POST /conversas

const criarConversaSchema = z.strictObject({
  numero: textoObrigatorio(40),
  instancia: textoObrigatorio(200),
  nome: textoObrigatorio(200).optional(),
  roteiro: textoObrigatorio(100),
  versaoRegras: textoObrigatorio(50),
  etapaAtual: textoObrigatorio(50),
  servicoId: z.uuid().optional(),
})

export const criarConversa = rotaIntegracao('atendimento', async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarConversaSchema)
  const { ddd, telefone } = telefoneValido(b.numero)

  const r = checar(
    await ctx.db.rpc('integracao_atendimento_criar_conversa', {
      p_conta_id: ctx.contaId,
      p_usuario_id: ctx.usuarioSistemaId,
      p_instancia: b.instancia,
      p_numero: soDigitos(b.numero),
      p_ddd: ddd,
      p_telefone: telefone,
      p_nome: b.nome ?? formatarTelefone(ddd, telefone),
      p_roteiro: b.roteiro,
      p_versao_regras: b.versaoRegras,
      p_etapa_atual: b.etapaAtual,
      p_servico_id: b.servicoId ?? null,
    }),
  ) as Record<string, string>

  // O bot só atende contato novo: número já cadastrado (com ou sem o 9º dígito) é conflito.
  if (r.conflito) {
    throw new ApiError('CONFLITO', 'Já existe contato com este número.', [
      { field: 'contatoId', message: r.contatoId! },
    ])
  }
  return criado(r)
})

// ------------------------------------------------- POST /conversas/:id/mensagens

const mensagemSchema = z
  .strictObject({
    autor: z.enum(['cliente', 'bot', 'humano']),
    tipo: z.enum(['texto', 'audio', 'imagem', 'documento', 'outro']).default('texto'),
    conteudo: texto(10_000).optional(),
    midiaCaminho: textoObrigatorio(500).optional(),
    idExterno: textoObrigatorio(200).optional(),
  })
  .refine((m) => m.conteudo || m.midiaCaminho, {
    message: 'Informe conteudo ou midiaCaminho.',
    path: ['conteudo'],
  })

export const gravarMensagem = rotaIntegracao<{ id: string }>(
  'atendimento',
  async ({ req, params, ctx }) => {
    const conversaId = idDaRota(params.id, 'Conversa')
    const b = await lerCorpo(req, mensagemSchema)
    const r = checar(
      await ctx.db.rpc('integracao_atendimento_gravar_mensagem', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioSistemaId,
        p_conversa_id: conversaId,
        p_autor: b.autor,
        p_tipo: b.tipo,
        p_conteudo: b.conteudo ?? null,
        p_midia_caminho: b.midiaCaminho ?? null,
        p_id_externo: b.idExterno ?? null,
      }),
    ) as { id: string; criada: boolean }
    // Repetição do mesmo idExterno: 200 com a mensagem já gravada.
    return r.criada ? criado(r) : json(r)
  },
)

// ------------------------------------------------- PATCH /triagens/:id

const atualizarTriagemSchema = z.strictObject({
  etapaAtual: textoObrigatorio(50).optional(),
  campos: z.record(z.string().min(1).max(100), z.unknown()).optional(),
  tentativasInvalidas: z.number().int().min(0).max(1000).optional(),
})

const COLUNAS_TRIAGEM =
  'id, conversa_id, contato_id, negocio_id, servico_id, roteiro, versao_regras, etapa_atual, campos, tentativas_invalidas, desfecho, motivo_desfecho, concluida_em, criado_em, atualizado_em'

export const atualizarTriagem = rotaIntegracao<{ id: string }>(
  'atendimento',
  async ({ req, params, ctx }) => {
    const id = idDaRota(params.id, 'Triagem')
    const b = await lerCorpo(req, atualizarTriagemSchema)
    exigirAlgumCampo(b)
    exigirSemDadoSensivel(b.campos, 'campos')
    checar(
      await ctx.db.rpc('integracao_atendimento_atualizar_triagem', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioSistemaId,
        p_triagem_id: id,
        p_etapa_atual: b.etapaAtual ?? null,
        p_campos: b.campos ?? null,
        p_tentativas_invalidas: b.tentativasInvalidas ?? null,
      }),
    )
    const t = checar(
      await ctx.db
        .from('triagem')
        .select(COLUNAS_TRIAGEM)
        .eq('id', id)
        .eq('conta_id', ctx.contaId)
        .single(),
    )
    return json(camelizarTriagem(t as Record<string, unknown>))
  },
)

function camelizarTriagem(t: Record<string, unknown>) {
  // `campos` é dado do roteiro (chaves definidas pela conta): não muda o caso das chaves.
  const { campos, ...resto } = t
  const saida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(resto)) {
    saida[k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())] = v
  }
  return { ...saida, campos }
}

// ------------------------------------------------- POST /triagens/:id/concluir

const concluirSchema = z.strictObject({
  desfecho: z.enum(['reuniao', 'desqualificado', 'humano']),
  motivo: texto(500).optional(),
  // { nome_interno: valor } dos campos personalizados de negócio da conta.
  campos: z
    .record(
      z.string().min(1).max(100),
      z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
    )
    .optional(),
  // Etapa de destino do negócio (configurada no fluxo do n8n). Sem ela, o negócio não se move.
  etapaId: z.uuid().optional(),
  // Resumo da triagem: vira nota no negócio.
  resumo: texto(10_000).optional(),
})

export const concluirTriagem = rotaIntegracao<{ id: string }>(
  'atendimento',
  async ({ req, params, ctx }) => {
    const id = idDaRota(params.id, 'Triagem')
    const b = await lerCorpo(req, concluirSchema)
    exigirSemDadoSensivel(b.campos, 'campos')
    const r = checar(
      await ctx.db.rpc('integracao_atendimento_concluir_triagem', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioSistemaId,
        p_triagem_id: id,
        p_desfecho: b.desfecho,
        p_motivo: b.motivo || null,
        p_campos: b.campos ?? {},
        p_etapa_id: b.etapaId ?? null,
        p_resumo: b.resumo || null,
      }),
    )
    return json(r)
  },
)

// ------------------------------------------------- POST /consentimentos

const consentimentoSchema = z.strictObject({
  conversaId: z.uuid(),
  finalidade: textoObrigatorio(100),
  versaoTexto: textoObrigatorio(50),
  aceitoEm: z.iso.datetime({ offset: true }),
})

export const registrarConsentimento = rotaIntegracao('atendimento', async ({ req, ctx }) => {
  const b = await lerCorpo(req, consentimentoSchema)
  const id = checar(
    await ctx.db.rpc('integracao_atendimento_registrar_consentimento', {
      p_conta_id: ctx.contaId,
      p_usuario_id: ctx.usuarioSistemaId,
      p_conversa_id: b.conversaId,
      p_finalidade: b.finalidade,
      p_versao_texto: b.versaoTexto,
      p_aceito_em: b.aceitoEm,
    }),
  ) as string
  return criado({ id })
})
