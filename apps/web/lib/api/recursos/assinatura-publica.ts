// Link de assinatura do cliente (/a/:token) e verificação pública (E9). Sem sessão.
// Rodam com service_role: a conta vem do envelope achado pelo hash do token (ou pelo código de
// verificação / hash do PDF), nunca do corpo da requisição (regra 4).
import { ApiError, validacao } from '../erros'
import { checar, json } from '../resposta'
import { rotaPublica } from '../rota'
import { clienteServico } from '../supabase-servico'
import { lerCorpo, z } from '../validacao'
import { passoAtual } from '../../assinatura/fluxo'
import { mascararTelefone } from '../../assinatura/modelos'
import { codigoDoPdf } from '../../assinatura/pdf'
import {
  ESPERA_REENVIO_S,
  MAX_TENTATIVAS_CODIGO,
  VALIDADE_CODIGO_MIN,
  codigoConfere,
  hashCodigo,
  normalizarCodigoVerificacao,
  novoCodigo,
  sha256,
  siglaDaConta,
} from '../../assinatura/seguranca'
import { tema } from '../../tema'
import {
  carregarPorToken,
  cidadeDasCoordenadas,
  emailConfigurado,
  enviarEmail,
  enviarWhatsapp,
  estadoPublico,
  finalizar,
  gravarArquivo,
  idDoArquivo,
  lerArquivo,
  registrarEvento,
  type EnvelopeCompleto,
} from '../../assinatura/servico'

const dataUrl = (mime: RegExp, max: number) =>
  z
    .string()
    .max(Math.ceil(max * 1.4) + 100)
    .transform((v, c) => {
      const m = v.match(/^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/)
      if (!m || !mime.test(m[1]!)) {
        c.addIssue({ code: 'custom', message: 'Imagem inválida.' })
        return z.NEVER
      }
      const bytes = new Uint8Array(Buffer.from(m[2]!, 'base64'))
      if (bytes.length === 0 || bytes.length > max) {
        c.addIssue({ code: 'custom', message: 'Imagem grande demais.' })
        return z.NEVER
      }
      return { mime: m[1]!, bytes }
    })

const acaoSchema = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('abrir') }),
  z.object({ acao: z.literal('aceitar') }),
  z.object({ acao: z.literal('enviar_codigo'), canal: z.enum(['whatsapp', 'email']) }),
  z.object({ acao: z.literal('validar_codigo'), codigo: z.string().trim().max(10) }),
  z.object({ acao: z.literal('selfie'), imagem: dataUrl(/^image\/jpeg$/, 3_000_000) }),
  z.object({
    acao: z.literal('nome'),
    nome: z.string().trim().min(3, 'Digite o nome completo.').max(120),
    desenho: dataUrl(/^image\/png$/, 600_000).optional(),
    localizacao: z
      .union([
        z.object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
          precisao: z.number().min(0).max(1_000_000).optional(),
        }),
        z.object({ negado: z.literal(true) }),
      ])
      .optional(),
  }),
  z.object({ acao: z.literal('assinar') }),
])

function exigirPasso(env: EnvelopeCompleto, ...aceitos: string[]) {
  const passo = passoAtual(
    env.opcoes,
    env.eventos.map((e) => e.tipo),
    env.status,
    new Date(env.expira_em),
  )
  if (passo === 'expirado')
    throw new ApiError('REGRA_NEGOCIO', 'Este link venceu. Peça um novo ao escritório.')
  if (passo === 'cancelado')
    throw new ApiError('REGRA_NEGOCIO', 'Este envio foi cancelado pelo escritório.')
  if (!aceitos.includes(passo))
    throw new ApiError('CONFLITO', 'Esta etapa já foi feita. Atualize a página.')
}

/** GET /api/publico/assinatura/:token: o que a página do cliente precisa mostrar. */
export const estado = rotaPublica<{ token: string }>(async ({ params }) => {
  const env = await carregarPorToken(clienteServico(), params.token)
  return json(estadoPublico(env))
})

/** POST /api/publico/assinatura/:token { acao, ... }: um passo do cliente. */
export const acao = rotaPublica<{ token: string }>(async ({ req, params }) => {
  const sv = clienteServico()
  const env = await carregarPorToken(sv, params.token)
  const b = await lerCorpo(req, acaoSchema)

  switch (b.acao) {
    case 'abrir': {
      if (
        !env.eventos.some((e) => e.tipo === 'aberto') &&
        ['enviado', 'aberto'].includes(env.status)
      ) {
        await registrarEvento(sv, env, 'aberto', req)
        if (env.status === 'enviado')
          checar(
            await sv
              .from('envelope')
              .update({ status: 'aberto' })
              .eq('id', env.id)
              .eq('conta_id', env.conta_id),
          )
      }
      break
    }
    case 'aceitar': {
      exigirPasso(env, 'ler')
      await registrarEvento(sv, env, 'aceite', req, { documentoSha256: env.documento.sha256 })
      break
    }
    case 'enviar_codigo': {
      exigirPasso(env, 'codigo')
      const permitido =
        b.canal === 'whatsapp'
          ? env.opcoes.whatsapp && env.numero_whatsapp
          : env.opcoes.email && env.email && emailConfigurado()
      if (!permitido) throw validacao('Este canal não está disponível para este envio.', 'canal')
      if (env.codigo_enviado_em) {
        const passou = (Date.now() - new Date(env.codigo_enviado_em).getTime()) / 1000
        if (passou < ESPERA_REENVIO_S)
          throw new ApiError(
            'RATE_LIMIT',
            `Espere ${Math.ceil(ESPERA_REENVIO_S - passou)} segundos para pedir outro código.`,
          )
      }
      const codigo = novoCodigo()
      const texto = `${codigo} é o seu código para assinar o documento "${env.documento.titulo ?? 'documento'}" de ${env.conta.nome}. Vale por ${VALIDADE_CODIGO_MIN} minutos. Não passe este código para ninguém.`
      const foi =
        b.canal === 'whatsapp'
          ? await enviarWhatsapp(env.numero_whatsapp!, texto)
          : await enviarEmail(env.email!, `Código para assinar: ${codigo}`, texto)
      if (!foi)
        throw new ApiError(
          'ERRO_INTERNO',
          b.canal === 'whatsapp'
            ? 'Não deu para mandar pelo WhatsApp agora. Tente por e-mail ou daqui a pouco.'
            : 'Não deu para mandar o e-mail agora. Tente pelo WhatsApp ou daqui a pouco.',
        )
      const agora = new Date()
      checar(
        await sv
          .from('envelope')
          .update({
            codigo_hash: hashCodigo(env.id, codigo),
            codigo_expira_em: new Date(
              agora.getTime() + VALIDADE_CODIGO_MIN * 60_000,
            ).toISOString(),
            codigo_enviado_em: agora.toISOString(),
            tentativas_codigo: 0,
          })
          .eq('id', env.id)
          .eq('conta_id', env.conta_id),
      )
      await registrarEvento(sv, env, 'codigo_enviado', req, { canal: b.canal })
      break
    }
    case 'validar_codigo': {
      exigirPasso(env, 'codigo')
      if (!env.codigo_hash) throw new ApiError('REGRA_NEGOCIO', 'Peça o código primeiro.')
      if (env.tentativas_codigo >= MAX_TENTATIVAS_CODIGO)
        throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Peça um novo código.')
      if (env.codigo_expira_em && new Date(env.codigo_expira_em).getTime() < Date.now())
        throw new ApiError('REGRA_NEGOCIO', 'O código venceu. Peça um novo.')
      const canal = [...env.eventos].reverse().find((e) => e.tipo === 'codigo_enviado')?.dados.canal
      if (!codigoConfere(env.id, b.codigo.replace(/\D/g, ''), env.codigo_hash)) {
        const tentativas = env.tentativas_codigo + 1
        checar(
          await sv
            .from('envelope')
            .update({ tentativas_codigo: tentativas })
            .eq('id', env.id)
            .eq('conta_id', env.conta_id),
        )
        await registrarEvento(sv, env, 'codigo_invalido', req, { canal })
        const restam = MAX_TENTATIVAS_CODIGO - tentativas
        throw validacao(
          restam > 0
            ? `Código errado. ${restam === 1 ? 'Resta 1 tentativa' : `Restam ${restam} tentativas`}.`
            : 'Código errado. Peça um novo código.',
          'codigo',
        )
      }
      checar(
        await sv
          .from('envelope')
          .update({ codigo_hash: null, codigo_expira_em: null })
          .eq('id', env.id)
          .eq('conta_id', env.conta_id),
      )
      await registrarEvento(sv, env, 'codigo_validado', req, {
        canal,
        destino: canal === 'whatsapp' ? mascararTelefone(env.numero_whatsapp) : null,
      })
      break
    }
    case 'selfie': {
      exigirPasso(env, 'selfie')
      if (b.imagem.bytes[0] !== 0xff || b.imagem.bytes[1] !== 0xd8)
        throw validacao('Foto inválida.', 'imagem')
      const id = await gravarArquivo(
        sv,
        env.conta_id,
        env.id,
        'selfie',
        'image/jpeg',
        b.imagem.bytes,
      )
      await registrarEvento(sv, env, 'selfie', req, { arquivo: id, sha256: sha256(b.imagem.bytes) })
      break
    }
    case 'nome': {
      exigirPasso(env, 'nome', 'revisar')
      if (env.opcoes.localizacao && b.localizacao) {
        if ('negado' in b.localizacao)
          await registrarEvento(sv, env, 'localizacao', req, { negado: true })
        else {
          const cidade = await cidadeDasCoordenadas(b.localizacao.lat, b.localizacao.lng)
          await registrarEvento(sv, env, 'localizacao', req, { ...b.localizacao, cidade })
        }
      }
      let desenho: string | null = null
      if (b.desenho) {
        if (b.desenho.bytes[0] !== 0x89) throw validacao('Desenho inválido.', 'desenho')
        desenho = await gravarArquivo(
          sv,
          env.conta_id,
          env.id,
          'desenho',
          'image/png',
          b.desenho.bytes,
        )
      }
      await registrarEvento(sv, env, 'nome', req, {
        nome: b.nome,
        desenho: Boolean(desenho),
        ...(desenho ? { arquivo: desenho, sha256: sha256(b.desenho!.bytes) } : {}),
      })
      break
    }
    case 'assinar': {
      exigirPasso(env, 'revisar')
      await registrarEvento(sv, env, 'concluido', req, { documentoSha256: env.documento.sha256 })
      if (env.exige_escritorio) {
        checar(
          await sv
            .from('envelope')
            .update({ status: 'aguardando_escritorio' })
            .eq('id', env.id)
            .eq('conta_id', env.conta_id),
        )
      } else {
        await finalizar(sv, req, env.id)
      }
      break
    }
  }
  const depois = await carregarPorToken(sv, params.token)
  return json(estadoPublico(depois))
})

/** GET /api/publico/assinatura/:token/pdf: o documento (assinado, quando pronto). */
export const pdf = rotaPublica<{ token: string }>(async ({ params }) => {
  const sv = clienteServico()
  const env = await carregarPorToken(sv, params.token)
  const ev = checar(
    await sv
      .from('evidencia_final')
      .select('caminho_pdf_assinado')
      .eq('envelope_id', env.id)
      .maybeSingle(),
  ) as { caminho_pdf_assinado: string } | null
  if (!ev && env.status === 'cancelado')
    throw new ApiError('REGRA_NEGOCIO', 'Este envio foi cancelado.')
  const a = await lerArquivo(sv, idDoArquivo(ev?.caminho_pdf_assinado ?? env.documento.caminho_pdf))
  const nome = `${env.documento.titulo ?? 'documento'}${ev ? ' - assinado' : ''}.pdf`
  return new Response(Buffer.from(a.bytes), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
      'cache-control': 'private, no-store',
    },
  })
})

// ---------------------------------------------------------------- verificação

export interface ResultadoVerificacao {
  encontrado: boolean
  integro: boolean | null
  codigo: string | null
  documento: string | null
  escritorio: string | null
  assinaturas: { quem: string; em: string }[]
  cadeiaIntegra: boolean | null
}

async function resumoPorCodigo(
  codigo: string,
): Promise<{ r: ResultadoVerificacao; sha: string | null }> {
  const sv = clienteServico()
  const env = checar(
    await sv
      .from('envelope')
      .select(
        'id, status, conta:conta_id(nome), documentos:envelope_documento(documento:documento_id(titulo)), evidencia:evidencia_final(sha256_final), eventos:evento_assinatura(tipo, ocorrido_em, dados)',
      )
      .eq('codigo_verificacao', codigo)
      .maybeSingle(),
  ) as {
    id: string
    status: string
    conta: { nome: string }
    documentos: { documento: { titulo: string | null } }[]
    evidencia: { sha256_final: string } | { sha256_final: string }[] | null
    eventos: { tipo: string; ocorrido_em: string; dados: Record<string, unknown> }[]
  } | null
  if (!env)
    return {
      r: {
        encontrado: false,
        integro: null,
        codigo,
        documento: null,
        escritorio: null,
        assinaturas: [],
        cadeiaIntegra: null,
      },
      sha: null,
    }
  const ev = Array.isArray(env.evidencia) ? env.evidencia[0] : env.evidencia
  const assinaturas: { quem: string; em: string }[] = []
  const concl = env.eventos.find((e) => e.tipo === 'concluido')
  const nome = [...env.eventos].reverse().find((e) => e.tipo === 'nome')
  if (concl)
    assinaturas.push({ quem: String(nome?.dados.nome ?? 'Cliente'), em: concl.ocorrido_em })
  const esc = env.eventos.find((e) => e.tipo === 'escritorio_assinou')
  if (esc) assinaturas.push({ quem: env.conta.nome, em: esc.ocorrido_em })
  const cadeia = checar(
    await sv.rpc('assinatura_cadeia_integra', { p_envelope_id: env.id }),
  ) as boolean
  return {
    r: {
      encontrado: true,
      integro: null,
      codigo,
      documento: env.documentos[0]?.documento.titulo ?? null,
      escritorio: env.conta.nome,
      assinaturas: ev ? assinaturas : [],
      cadeiaIntegra: cadeia,
    },
    sha: ev?.sha256_final ?? null,
  }
}

/**
 * POST /api/publico/verificar: JSON { codigo } ou o PDF no corpo (application/pdf ou
 * multipart "arquivo"). Não devolve dados pessoais além do nome de quem assinou.
 */
export const verificar = rotaPublica(async ({ req }) => {
  const tipo = req.headers.get('content-type') ?? ''
  let bytes: Uint8Array | null = null
  let codigo: string | null = null
  if (tipo.startsWith('application/json')) {
    const b = await lerCorpo(req, z.object({ codigo: z.string().max(40) }))
    codigo = normalizarCodigoVerificacao(b.codigo)
    if (!codigo) throw validacao('Código inválido. Ele tem o formato CJ-XXXX-XXXX.', 'codigo')
  } else {
    if (tipo.startsWith('multipart/form-data')) {
      const f = (await req.formData()).get('arquivo')
      if (f && typeof f !== 'string') bytes = new Uint8Array(await f.arrayBuffer())
    } else {
      bytes = new Uint8Array(await req.arrayBuffer())
    }
    if (!bytes?.length) throw validacao('Envie o PDF ou digite o código.', 'arquivo')
    if (bytes.length > 20 * 1024 * 1024) throw validacao('PDF maior que 20 MB.', 'arquivo')
  }

  if (bytes) {
    const hash = sha256(bytes)
    const sv = clienteServico()
    const porHash = checar(
      await sv
        .from('evidencia_final')
        .select('envelope:envelope_id(codigo_verificacao)')
        .eq('sha256_final', hash)
        .maybeSingle(),
    ) as { envelope: { codigo_verificacao: string } } | null
    codigo = porHash?.envelope.codigo_verificacao ?? (await codigoDoPdf(bytes))
    if (!codigo)
      return json({
        encontrado: false,
        integro: false,
        codigo: null,
        documento: null,
        escritorio: null,
        assinaturas: [],
        cadeiaIntegra: null,
      } satisfies ResultadoVerificacao)
    const { r, sha } = await resumoPorCodigo(codigo)
    return json({ ...r, integro: r.encontrado ? sha === hash : false })
  }
  const { r } = await resumoPorCodigo(codigo!)
  return json(r)
})

/**
 * GET /api/publico/verificar: nome e cor do escritório desta instalação (conta mestre, a mais
 * antiga), para o topo da página pública. Nada além do que já está no site.
 */
export const marca = rotaPublica(async () => {
  const c = checar(
    await clienteServico()
      .from('conta')
      .select('nome, cor_marca, logo')
      .order('criado_em', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ) as { nome: string; cor_marca: string | null; logo: string | null } | null
  return json({
    nome: c?.nome ?? 'Verificação de assinatura',
    sigla: c ? siglaDaConta(c.nome) : 'AS',
    cor: tema(c?.cor_marca).marca,
    logo: c?.logo ?? null,
  })
})
