// Assinatura pelo escritório (E9): modelos, prévia, envio, acompanhamento, assinatura do
// escritório e PDF. Tudo pela RLS do usuário; só a finalização (PDF assinado e evidência
// imutável) usa service_role, com a conta do envelope lido pela RLS.
import { ApiError, naoEncontrado } from '../erros'
import { checar, criado, json } from '../resposta'
import { rota } from '../rota'
import type { Contexto } from '../contexto'
import { clienteServico } from '../supabase-servico'
import { idDaRota, lerCorpo, lerQuery, texto, z } from '../validacao'
import {
  CAMPOS,
  CAMPOS_DIGITAVEIS,
  MODELOS_PADRAO,
  TIPOS,
  dataPorExtenso,
  formatarCpf,
  mascararCpf,
  preencher,
  type Campo,
  type TipoDocumento,
  type ValoresCampos,
} from '../../assinatura/modelos'
import { OPCOES_PADRAO, rotuloStatus } from '../../assinatura/fluxo'
import { gerarDocumento } from '../../assinatura/pdf'
import {
  VALIDADE_LINK_DIAS,
  novoCodigoVerificacao,
  novoToken,
  sha256,
  siglaDaConta,
} from '../../assinatura/seguranca'
import {
  carregarEnvelope,
  emailConfigurado,
  enviarWhatsapp,
  exigirChave,
  finalizar,
  gravarArquivo,
  idDoArquivo,
  lerArquivo,
  linkAssinatura,
  linkVerificacao,
  localDoEnvelope,
  registrarEvento,
  textoDoEvento,
  type EnvelopeCompleto,
} from '../../assinatura/servico'
import { lerConfigBot } from '../../bot/config'
import { tema } from '../../tema'

const tipoSchema = z.enum(['contrato', 'procuracao', 'declaracao'])

function exigirAdmin(ctx: Contexto) {
  if (ctx.usuario.papel === 'membro')
    throw new ApiError('SEM_PERMISSAO', 'Só dono e admin editam os modelos.')
}

interface ModeloSalvo {
  id: string
  tipo: TipoDocumento
  nome: string
  conteudo: string
  exige_escritorio: boolean
  versao: number
}

async function modelosDaConta(ctx: Contexto) {
  const linhas = checar(
    await ctx.supabase
      .from('modelo_documento')
      .select('id, tipo, nome, conteudo, exige_escritorio, versao'),
  ) as ModeloSalvo[]
  return TIPOS.map((tipo) => {
    const s = linhas.find((l) => l.tipo === tipo)
    const p = MODELOS_PADRAO[tipo]
    return s
      ? {
          tipo,
          nome: s.nome,
          conteudo: s.conteudo,
          exigeEscritorio: s.exige_escritorio,
          versao: s.versao,
          padrao: false,
        }
      : {
          tipo,
          nome: p.nome,
          conteudo: p.conteudo,
          exigeEscritorio: p.exigeEscritorio,
          versao: 0,
          padrao: true,
        }
  })
}

/** GET /assinaturas/modelos */
export const listarModelos = rota(async ({ ctx }) =>
  json({
    data: await modelosDaConta(ctx),
    // Regra 13: a tela de Configurações mostra o que falta configurar no servidor.
    config: {
      chave: Boolean(process.env.DADOS_SENSIVEIS_CHAVE),
      email: emailConfigurado(),
      whatsapp: Boolean(process.env.EVOLUTION_API_KEY),
      dominio: Boolean(lerConfigBot().dominioCrm),
    },
  }),
)

/** PUT /assinaturas/modelos/:tipo { nome, conteudo, exigeEscritorio } (dono e admin) */
export const salvarModelo = rota<{ tipo: string }>(async ({ req, params, ctx }) => {
  exigirAdmin(ctx)
  const tipo = tipoSchema.parse(params.tipo)
  const b = await lerCorpo(
    req,
    z.strictObject({
      nome: z.string().trim().min(3).max(120),
      conteudo: z.string().trim().min(20).max(20_000),
      exigeEscritorio: z.boolean(),
    }),
  )
  const atual = checar(
    await ctx.supabase.from('modelo_documento').select('id, versao').eq('tipo', tipo).maybeSingle(),
  ) as { id: string; versao: number } | null
  const dados = { nome: b.nome, conteudo: b.conteudo, exige_escritorio: b.exigeEscritorio }
  if (atual)
    checar(
      await ctx.supabase
        .from('modelo_documento')
        .update({ ...dados, versao: atual.versao + 1 })
        .eq('id', atual.id),
    )
  else
    checar(
      await ctx.supabase
        .from('modelo_documento')
        .insert({ ...dados, tipo, conta_id: ctx.conta.id }),
    )
  const m = (await modelosDaConta(ctx)).find((x) => x.tipo === tipo)
  return json(m)
})

// ---------------------------------------------------------------- dados para o documento

interface NegocioFicha {
  id: string
  contato_id: string
  contato: {
    id: string
    nome: string
    email: string | null
    telefones: { telefone_normalizado: string; ddd: string | null; principal: boolean }[]
  }
  servico: { nome: string } | null
}

async function negocioDaFicha(ctx: Contexto, id: string): Promise<NegocioFicha> {
  const n = checar(
    await ctx.supabase
      .from('negocio')
      .select(
        'id, contato_id, contato:contato_id(id, nome, email, telefones:telefone_contato(telefone_normalizado, ddd, principal)), servico:servico_id(nome)',
      )
      .eq('id', id)
      .is('deletado_em', null)
      .maybeSingle(),
  ) as NegocioFicha | null
  if (!n) throw naoEncontrado('Atendimento')
  return n
}

/** Número para o WhatsApp: 55 + DDD + número. */
function numeroWhatsapp(n: NegocioFicha): string | null {
  const t = [...n.contato.telefones].sort((a, b) => Number(b.principal) - Number(a.principal))[0]
  if (!t) return null
  let d = `${t.ddd ?? ''}${t.telefone_normalizado}`.replace(/\D/g, '')
  if (d.startsWith('55') && d.length >= 12) return d
  if (d.length === 10 || d.length === 11) d = `55${d}`
  return d.length >= 12 ? d : null
}

// Mesmos campos de CAMPOS_DIGITAVEIS (lib/assinatura/modelos.ts).
const camposSchema = z.strictObject({
  cpf: texto(20).optional(),
  endereco: texto(300).optional(),
  honorarios: texto(300).optional(),
  cidade: texto(80).optional(),
})

async function valoresDoDocumento(
  ctx: Contexto,
  n: NegocioFicha,
  digitados: Partial<Record<string, string | undefined>>,
): Promise<ValoresCampos> {
  const cpfFicha = checar(
    await ctx.supabase.rpc('assinatura_cpf_contato', {
      p_contato_id: n.contato_id,
      p_chave_cifra: process.env.DADOS_SENSIVEIS_CHAVE ?? '',
    }),
  ) as string | null
  const cpf = digitados.cpf?.trim() || cpfFicha || ''
  return {
    nome: n.contato.nome,
    cpf: cpf ? formatarCpf(cpf) : '',
    endereco: digitados.endereco ?? '',
    beneficio: n.servico?.nome ?? '',
    honorarios: digitados.honorarios ?? '',
    escritorio: ctx.conta.nome,
    cidade: digitados.cidade ?? '',
    data: dataPorExtenso(new Date(), ctx.conta.fusoHorario),
  }
}

function assinantesDo(tipo: TipoDocumento, nome: string, escritorio: string): string[] {
  if (tipo === 'contrato') return [`CONTRATANTE: ${nome}`, `CONTRATADO: ${escritorio}`]
  if (tipo === 'procuracao') return [`OUTORGANTE: ${nome}`]
  return [`DECLARANTE: ${nome}`]
}

const previaSchema = z.object({ negocioId: z.uuid(), tipo: tipoSchema, ...camposSchema.shape })

/**
 * GET /assinaturas/previa?negocioId&tipo[&cpf&endereco&honorarios&cidade]: texto preenchido,
 * campos que faltam e para onde o código pode ir. CPF aparece mascarado na prévia.
 */
export const previa = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, previaSchema)
  const n = await negocioDaFicha(ctx, p.negocioId)
  const modelo = (await modelosDaConta(ctx)).find((m) => m.tipo === p.tipo)!
  const valores = await valoresDoDocumento(ctx, n, p)
  const { texto: t, faltando } = preencher(modelo.conteudo, {
    ...valores,
    cpf: valores.cpf ? (mascararCpf(valores.cpf) ?? valores.cpf) : '',
  })
  return json({
    titulo: modelo.nome,
    texto: t,
    faltando: faltando.map((c) => ({
      campo: c,
      rotulo: CAMPOS[c],
      digitavel: CAMPOS_DIGITAVEIS.includes(c),
    })),
    exigeEscritorio: modelo.exigeEscritorio,
    padrao: modelo.padrao,
    preenchidos: (['nome', 'cpf', 'beneficio'] as Campo[]).filter((c) => valores[c]),
    contato: {
      nome: n.contato.nome,
      whatsapp: numeroWhatsapp(n),
      email: n.contato.email,
    },
    emailConfigurado: emailConfigurado(),
    whatsappConfigurado: Boolean(lerConfigBot().evolutionUrl),
  })
})

// ---------------------------------------------------------------- envio

const opcoesSchema = z.strictObject({
  whatsapp: z.boolean(),
  email: z.boolean(),
  selfie: z.boolean(),
  localizacao: z.boolean(),
  govbr: z.boolean(),
})

const envioSchema = z.strictObject({
  negocioId: z.uuid(),
  tipo: tipoSchema,
  campos: camposSchema.optional(),
  opcoes: opcoesSchema.optional(),
  /** true: a Deyzi manda o link pelo WhatsApp. false: só cria (botão "Copiar link"). */
  enviar: z.boolean().default(true),
})

function mensagemDoLink(nome: string, titulo: string, escritorio: string, link: string) {
  const primeiro = nome.split(/\s+/)[0]
  return `Olá, ${primeiro}! Aqui é do ${escritorio}. Segue o link para assinar o ${titulo.toLowerCase()}: ${link}\n\nÉ rápido, pelo celular, e o link vale por ${VALIDADE_LINK_DIAS} dias.`
}

/** POST /assinaturas/envelopes: gera o PDF, cria o envelope e (se pedido) manda pela Deyzi. */
export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, envioSchema)
  exigirChave()
  const opcoes = { ...OPCOES_PADRAO, ...b.opcoes }
  const n = await negocioDaFicha(ctx, b.negocioId)
  const modelo = (await modelosDaConta(ctx)).find((m) => m.tipo === b.tipo)!
  const valores = await valoresDoDocumento(ctx, n, b.campos ?? {})
  const { texto: conteudo, faltando } = preencher(modelo.conteudo, valores)
  const digitaveis = faltando.filter((c) => CAMPOS_DIGITAVEIS.includes(c))
  if (digitaveis.length)
    throw new ApiError(
      'VALIDACAO',
      `Preencha antes de enviar: ${digitaveis.map((c) => CAMPOS[c]).join(', ')}.`,
      digitaveis.map((c) => ({
        field: `campos.${c}`,
        message: `Falta ${CAMPOS[c].toLowerCase()}.`,
      })),
    )
  const whatsapp = numeroWhatsapp(n)
  if (opcoes.whatsapp && !whatsapp) opcoes.whatsapp = false
  if (opcoes.email && !n.contato.email) opcoes.email = false
  if (b.enviar && !whatsapp)
    throw new ApiError('REGRA_NEGOCIO', 'O cliente não tem WhatsApp cadastrado. Use "Copiar link".')

  const { token, hash } = novoToken()
  const codigo = novoCodigoVerificacao(siglaDaConta(ctx.conta.nome))
  const pdf = await gerarDocumento({
    titulo: modelo.nome,
    texto: conteudo,
    escritorio: ctx.conta.nome,
    codigo,
    cor: tema(
      (
        checar(
          await ctx.supabase.from('conta').select('cor_marca').eq('id', ctx.conta.id).single(),
        ) as {
          cor_marca: string | null
        }
      ).cor_marca,
    ).marca,
    assinantes: assinantesDo(b.tipo, n.contato.nome, ctx.conta.nome),
  })
  const shaPdf = sha256(pdf)

  const env = checar(
    await ctx.supabase
      .from('envelope')
      .insert({
        conta_id: ctx.conta.id,
        negocio_id: n.id,
        contato_id: n.contato_id,
        nome_signatario: n.contato.nome,
        numero_whatsapp: whatsapp,
        email: n.contato.email,
        opcoes,
        exige_escritorio: modelo.exigeEscritorio,
        codigo_verificacao: codigo,
        token_hash: hash,
        expira_em: new Date(Date.now() + VALIDADE_LINK_DIAS * 86_400_000).toISOString(),
        criado_por: ctx.usuario.id,
      })
      .select('id')
      .single(),
  ) as { id: string }

  try {
    const arquivo = await gravarArquivo(
      ctx.supabase,
      ctx.conta.id,
      env.id,
      'original',
      'application/pdf',
      pdf,
    )
    const doc = checar(
      await ctx.supabase
        .from('documento_assinavel')
        .insert({
          conta_id: ctx.conta.id,
          negocio_id: n.id,
          contato_id: n.contato_id,
          tipo: b.tipo,
          titulo: modelo.nome,
          versao_modelo: modelo.padrao ? 'padrao' : `v${modelo.versao}`,
          caminho_pdf: `arquivo:${arquivo}`,
          sha256: shaPdf,
          criado_por: ctx.usuario.id,
        })
        .select('id')
        .single(),
    ) as { id: string }
    checar(
      await ctx.supabase
        .from('envelope_documento')
        .insert({ envelope_id: env.id, documento_id: doc.id, conta_id: ctx.conta.id }),
    )
  } catch (e) {
    await ctx.supabase.from('envelope').update({ status: 'cancelado' }).eq('id', env.id)
    throw e
  }

  const link = linkAssinatura(req, token)
  let canal: 'whatsapp' | null = null
  if (b.enviar && whatsapp) {
    const foi = await enviarWhatsapp(
      whatsapp,
      mensagemDoLink(n.contato.nome, modelo.nome, ctx.conta.nome, link),
    )
    if (foi) canal = 'whatsapp'
  }
  await registrarEvento(ctx.supabase, { id: env.id, conta_id: ctx.conta.id }, 'enviado', null, {
    canal,
    usuario: ctx.usuario.nome,
    documentoSha256: shaPdf,
    modelo: modelo.padrao ? 'padrao' : `v${modelo.versao}`,
    cpfMascarado: mascararCpf(valores.cpf),
    opcoes,
  })
  return criado({
    id: env.id,
    link,
    enviadoPor: canal,
    erroEnvio:
      b.enviar && !canal ? 'Não deu para mandar pelo WhatsApp. Copie o link e mande.' : null,
  })
})

// ---------------------------------------------------------------- acompanhamento

function resumo(env: EnvelopeCompleto) {
  const local = localDoEnvelope(env.eventos)
  return {
    id: env.id,
    negocioId: env.negocio_id,
    contatoId: env.contato_id,
    titulo: env.documento.titulo ?? 'Documento',
    tipo: env.documento.tipo,
    signatario: env.nome_signatario,
    status: env.status,
    rotulo: rotuloStatus(env.status),
    exigeEscritorio: env.exige_escritorio,
    opcoes: env.opcoes,
    codigoVerificacao: env.codigo_verificacao,
    expiraEm: env.expira_em,
    criadoEm: env.criado_em,
    assinadoEm: env.assinado_em,
    escritorioAssinouEm: env.escritorio_assinou_em,
    linha: env.eventos
      .filter(
        (e) => !['codigo_enviado', 'codigo_invalido', 'localizacao', 'reenviado'].includes(e.tipo),
      )
      .map((e) => ({
        tipo: e.tipo,
        em: e.ocorrido_em,
        texto: textoDoEvento(e, local),
        detalhe:
          e.tipo === 'concluido'
            ? local
            : e.tipo === 'aberto'
              ? null
              : (e.dados.canal as string | undefined) === 'whatsapp'
                ? 'WhatsApp'
                : null,
      }))
      .filter((e) => e.texto),
  }
}

const listaSchema = z.object({ contatoId: z.uuid().optional(), negocioId: z.uuid().optional() })

/** GET /assinaturas/envelopes?contatoId&negocioId */
export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase
    .from('envelope')
    .select('id')
    .order('criado_em', { ascending: false })
    .limit(50)
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.negocioId) q = q.eq('negocio_id', p.negocioId)
  const ids = (checar(await q) as { id: string }[]).map((l) => l.id)
  const envs = await Promise.all(ids.map((id) => carregarEnvelope(ctx.supabase, id)))
  return json({ data: envs.filter((e): e is EnvelopeCompleto => Boolean(e)).map(resumo) })
})

async function envelopeDaConta(ctx: Contexto, id: string) {
  const env = await carregarEnvelope(ctx.supabase, idDaRota(id, 'Envio'))
  if (!env) throw naoEncontrado('Envio')
  return env
}

/** GET /assinaturas/envelopes/:id */
export const detalhe = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const env = await envelopeDaConta(ctx, params.id)
  return json({ ...resumo(env), linkVerificacao: linkVerificacao(req, env.codigo_verificacao) })
})

/** POST /assinaturas/envelopes/:id/assinar: o escritório assina (contrato de honorários). */
export const assinarEscritorio = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const env = await envelopeDaConta(ctx, params.id)
  if (env.status !== 'aguardando_escritorio')
    throw new ApiError('REGRA_NEGOCIO', 'O escritório assina depois do cliente.')
  await registrarEvento(ctx.supabase, env, 'escritorio_assinou', req, {
    usuario: ctx.usuario.nome,
    usuarioId: ctx.usuario.id,
  })
  checar(
    await ctx.supabase
      .from('envelope')
      .update({
        escritorio_assinou_em: new Date().toISOString(),
        escritorio_assinou_por: ctx.usuario.id,
      })
      .eq('id', env.id),
  )
  // Evidência imutável só pelo servidor; a conta vem do envelope que a RLS mostrou.
  await finalizar(clienteServico(), req, env.id)
  const depois = await envelopeDaConta(ctx, env.id)
  return json(resumo(depois))
})

/** POST /assinaturas/envelopes/:id/reenviar: novo link (o antigo deixa de valer). */
export const reenviar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const env = await envelopeDaConta(ctx, params.id)
  if (['assinado', 'aguardando_escritorio', 'cancelado'].includes(env.status))
    throw new ApiError('REGRA_NEGOCIO', 'Este envio não aceita novo link.')
  const b = await lerCorpo(req, z.strictObject({ enviar: z.boolean().default(true) }))
  const { token, hash } = novoToken()
  checar(
    await ctx.supabase
      .from('envelope')
      .update({
        token_hash: hash,
        expira_em: new Date(Date.now() + VALIDADE_LINK_DIAS * 86_400_000).toISOString(),
        status: env.status === 'expirado' ? 'enviado' : env.status,
      })
      .eq('id', env.id),
  )
  const link = linkAssinatura(req, token)
  let canal: 'whatsapp' | null = null
  if (b.enviar && env.numero_whatsapp) {
    const foi = await enviarWhatsapp(
      env.numero_whatsapp,
      mensagemDoLink(
        env.nome_signatario,
        env.documento.titulo ?? 'documento',
        env.conta.nome,
        link,
      ),
    )
    if (foi) canal = 'whatsapp'
  }
  await registrarEvento(ctx.supabase, env, 'reenviado', null, { canal, usuario: ctx.usuario.nome })
  return json({ id: env.id, link, enviadoPor: canal })
})

/** POST /assinaturas/envelopes/:id/cancelar */
export const cancelar = rota<{ id: string }>(async ({ params, ctx }) => {
  const env = await envelopeDaConta(ctx, params.id)
  if (['assinado', 'cancelado'].includes(env.status))
    throw new ApiError('REGRA_NEGOCIO', 'Este envio não pode ser cancelado.')
  checar(await ctx.supabase.from('envelope').update({ status: 'cancelado' }).eq('id', env.id))
  await registrarEvento(ctx.supabase, env, 'cancelado', null, { usuario: ctx.usuario.nome })
  return json({ id: env.id, status: 'cancelado' })
})

/** GET /assinaturas/envelopes/:id/pdf: assinado se houver, senão o original. */
export const baixarPdf = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const env = await envelopeDaConta(ctx, params.id)
  const ev = checar(
    await ctx.supabase
      .from('evidencia_final')
      .select('caminho_pdf_assinado')
      .eq('envelope_id', env.id)
      .maybeSingle(),
  ) as { caminho_pdf_assinado: string } | null
  const a = await lerArquivo(
    ctx.supabase,
    idDoArquivo(ev?.caminho_pdf_assinado ?? env.documento.caminho_pdf),
  )
  const nome = `${env.documento.titulo ?? 'documento'} - ${env.nome_signatario}${ev ? ' - assinado' : ''}.pdf`
  return new Response(Buffer.from(a.bytes), {
    headers: {
      'content-type': 'application/pdf',
      // ?ver=1: abre no navegador (botão "Certificado"); sem ele, baixa.
      'content-disposition': `${new URL(req.url).searchParams.get('ver') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(nome)}`,
      'cache-control': 'private, no-store',
    },
  })
})
