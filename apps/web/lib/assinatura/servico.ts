// Fluxo da assinatura (E9) com o banco: arquivos cifrados, eventos encadeados, envio pelo
// WhatsApp da Deyzi ou por e-mail e o PDF final com o certificado.
// O fluxo do cliente roda com service_role: a conta vem do envelope achado pelo hash do token,
// nunca do corpo da requisição (regra 4). O que o escritório faz passa pela RLS do usuário.
import { ApiError } from '../api/erros'
import { checar } from '../api/resposta'
import type { Supabase } from '../api/supabase'
import { lerConfigBot } from '../bot/config'
import { clienteEvolution } from '../bot/evolution'
import { tema } from '../tema'
import {
  passoAtual,
  passosDoEnvio,
  type OpcoesEnvelope,
  type Passo,
  type TipoEvento,
} from './fluxo'
import { mascararEmail, mascararTelefone } from './modelos'
import { anexarCertificado, type EventoCertificado } from './pdf'
import {
  ESPERA_REENVIO_S,
  aparelhoDoUserAgent,
  hashToken,
  ipDaRequisicao,
  sha256,
  siglaDaConta,
  tokenValido,
} from './seguranca'

export const chaveCifra = () => process.env.DADOS_SENSIVEIS_CHAVE ?? ''

export function exigirChave(): string {
  const c = chaveCifra()
  if (!c)
    throw new ApiError(
      'REGRA_NEGOCIO',
      'Falta a chave dos dados sensíveis (DADOS_SENSIVEIS_CHAVE no .env do servidor). Veja o README do servidor.',
    )
  return c
}

/** Endereço público do CRM: DOMINIO_CRM do .env ou, sem ele, o endereço da requisição. */
export function urlBase(req: Request): string {
  const dominio = lerConfigBot().dominioCrm
  if (dominio) return `https://${dominio}`
  const u = new URL(req.url)
  return `${u.protocol}//${u.host}`
}

export const linkAssinatura = (req: Request, token: string) => `${urlBase(req)}/a/${token}`
export const linkVerificacao = (req: Request, codigo: string) =>
  `${urlBase(req)}/verificar?codigo=${encodeURIComponent(codigo)}`

const COLUNAS_ENVELOPE =
  'id, conta_id, negocio_id, contato_id, nome_signatario, numero_whatsapp, email, opcoes, exige_escritorio, codigo_verificacao, codigo_hash, codigo_expira_em, codigo_enviado_em, tentativas_codigo, status, expira_em, assinado_em, escritorio_assinou_em, escritorio_assinou_por, criado_em, conta:conta_id(id, nome, cor_marca, logo, fuso_horario), documentos:envelope_documento(documento:documento_id(id, tipo, titulo, caminho_pdf, sha256)), eventos:evento_assinatura(tipo, ocorrido_em, ip, user_agent, dados, hash, sequencia)'

export interface EventoLinha {
  tipo: TipoEvento
  ocorrido_em: string
  ip: string | null
  user_agent: string | null
  dados: Record<string, unknown>
  hash: string
  sequencia: number
}

export interface EnvelopeCompleto {
  id: string
  conta_id: string
  negocio_id: string
  contato_id: string
  nome_signatario: string
  numero_whatsapp: string | null
  email: string | null
  opcoes: OpcoesEnvelope
  exige_escritorio: boolean
  codigo_verificacao: string
  codigo_hash: string | null
  codigo_expira_em: string | null
  codigo_enviado_em: string | null
  tentativas_codigo: number
  status: string
  expira_em: string
  assinado_em: string | null
  escritorio_assinou_em: string | null
  escritorio_assinou_por: string | null
  criado_em: string
  conta: {
    id: string
    nome: string
    cor_marca: string | null
    logo: string | null
    fuso_horario: string
  }
  documento: {
    id: string
    tipo: string
    titulo: string | null
    caminho_pdf: string
    sha256: string
  }
  eventos: EventoLinha[]
}

function normalizar(linha: Record<string, unknown>): EnvelopeCompleto {
  const docs = (linha.documentos as { documento: EnvelopeCompleto['documento'] }[]) ?? []
  const eventos = ((linha.eventos as EventoLinha[]) ?? []).sort((a, b) => a.sequencia - b.sequencia)
  const { documentos: _d, ...resto } = linha
  return { ...(resto as unknown as EnvelopeCompleto), documento: docs[0]!.documento, eventos }
}

export async function carregarEnvelope(sb: Supabase, id: string): Promise<EnvelopeCompleto | null> {
  const l = checar(await sb.from('envelope').select(COLUNAS_ENVELOPE).eq('id', id).maybeSingle())
  return l ? normalizar(l as Record<string, unknown>) : null
}

export async function carregarPorToken(sb: Supabase, token: string): Promise<EnvelopeCompleto> {
  const nao = new ApiError('NAO_ENCONTRADO', 'Link de assinatura inválido.')
  if (!tokenValido(token)) throw nao
  const l = checar(
    await sb
      .from('envelope')
      .select(COLUNAS_ENVELOPE)
      .eq('token_hash', hashToken(token))
      .maybeSingle(),
  )
  if (!l) throw nao
  return normalizar(l as Record<string, unknown>)
}

export async function registrarEvento(
  sb: Supabase,
  env: Pick<EnvelopeCompleto, 'id' | 'conta_id'>,
  tipo: TipoEvento,
  req: Request | null,
  dados: Record<string, unknown> = {},
): Promise<void> {
  checar(
    await sb.from('evento_assinatura').insert({
      conta_id: env.conta_id,
      envelope_id: env.id,
      tipo,
      ip: req ? ipDaRequisicao(req) : null,
      user_agent: req ? (req.headers.get('user-agent') ?? '').slice(0, 400) || null : null,
      dados,
      hash: 'calculado-no-banco',
    }),
  )
}

// ---------------------------------------------------------------- arquivos

export async function gravarArquivo(
  sb: Supabase,
  contaId: string,
  envelopeId: string | null,
  tipo: 'original' | 'assinado' | 'selfie' | 'desenho',
  mime: string,
  bytes: Uint8Array,
): Promise<string> {
  const id = checar(
    await sb.rpc('arquivo_assinatura_gravar', {
      p_conta_id: contaId,
      p_envelope_id: envelopeId,
      p_tipo: tipo,
      p_mime: mime,
      p_base64: Buffer.from(bytes).toString('base64'),
      p_chave_cifra: exigirChave(),
    }),
  ) as string
  return id
}

export async function lerArquivo(
  sb: Supabase,
  id: string,
): Promise<{ bytes: Uint8Array; mime: string; sha256: string }> {
  const linhas = checar(
    await sb.rpc('arquivo_assinatura_ler', { p_id: id, p_chave_cifra: exigirChave() }),
  ) as { mime: string; sha256: string; base64: string }[]
  const l = linhas?.[0]
  if (!l) throw new ApiError('NAO_ENCONTRADO', 'Arquivo não encontrado.')
  return { bytes: new Uint8Array(Buffer.from(l.base64, 'base64')), mime: l.mime, sha256: l.sha256 }
}

export const idDoArquivo = (caminho: string) => caminho.replace(/^arquivo:/, '')

async function arquivoDoEnvelope(sb: Supabase, envelopeId: string, tipo: string) {
  const l = checar(
    await sb
      .from('arquivo_assinatura')
      .select('id')
      .eq('envelope_id', envelopeId)
      .eq('tipo', tipo)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ) as { id: string } | null
  return l ? lerArquivo(sb, l.id) : null
}

// ---------------------------------------------------------------- envio

/** Manda um texto pelo WhatsApp da Deyzi (Evolution). Devolve se foi. */
export async function enviarWhatsapp(numero: string, texto: string): Promise<boolean> {
  try {
    const cfg = lerConfigBot()
    if (!cfg.evolutionUrl || !cfg.evolutionChave) return false
    await clienteEvolution(cfg).enviarTexto(numero, texto, 0)
    return true
  } catch {
    return false
  }
}

async function enviarPdfWhatsapp(numero: string, pdf: Uint8Array, nome: string, legenda: string) {
  try {
    const cfg = lerConfigBot()
    if (!cfg.evolutionUrl || !cfg.evolutionChave) return false
    const ev = clienteEvolution(cfg)
    if (!ev.enviarDocumento) return false
    await ev.enviarDocumento(numero, Buffer.from(pdf).toString('base64'), nome, legenda)
    return true
  } catch {
    return false
  }
}

/**
 * E-mail pela API do Resend (a mesma chave do "Esqueci minha senha", RESEND_API_KEY). Sem chave
 * ou sem remetente, não manda (regra 12: o resto segue).
 */
export async function enviarEmail(para: string, assunto: string, texto: string): Promise<boolean> {
  const chave = process.env.RESEND_API_KEY
  const de = process.env.EMAIL_REMETENTE
  if (!chave || !de) return false
  const nome = process.env.EMAIL_NOME
  try {
    const r = await fetch(process.env.RESEND_URL ?? 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: nome ? `${nome} <${de}>` : de,
        to: [para],
        subject: assunto,
        text: texto,
      }),
      signal: AbortSignal.timeout(15_000),
    })
    return r.ok
  } catch {
    return false
  }
}

export const emailConfigurado = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE)

// ---------------------------------------------------------------- localização

/**
 * Cidade a partir das coordenadas (OpenStreetMap/Nominatim, grátis). GEOCODIFICACAO_URL vazia
 * desliga; erro ou demora volta null e o certificado mostra só as coordenadas.
 */
export async function cidadeDasCoordenadas(lat: number, lng: number): Promise<string | null> {
  const base = process.env.GEOCODIFICACAO_URL ?? 'https://nominatim.openstreetmap.org/reverse'
  if (!base) return null
  try {
    const u = new URL(base)
    u.searchParams.set('format', 'jsonv2')
    u.searchParams.set('lat', String(lat))
    u.searchParams.set('lon', String(lng))
    u.searchParams.set('zoom', '10')
    u.searchParams.set('accept-language', 'pt-BR')
    const r = await fetch(u, {
      headers: { 'user-agent': 'crm-juridico-assinatura/1.0' },
      signal: AbortSignal.timeout(3000),
    })
    if (!r.ok) return null
    const j = (await r.json()) as { address?: Record<string, string> }
    const a = j.address ?? {}
    const cidade = a.city ?? a.town ?? a.village ?? a.municipality
    const uf = (a['ISO3166-2-lvl4'] ?? '').replace(/^BR-/, '')
    return cidade ? [cidade, uf].filter(Boolean).join(', ') : null
  } catch {
    return null
  }
}

export function coordenadasTexto(lat: number, lng: number): string {
  const f = (n: number) => n.toFixed(2).replace('.', ',')
  return `${f(lat)} / ${f(lng)}`
}

// ---------------------------------------------------------------- textos

const ROTULO_CANAL: Record<string, string> = { whatsapp: 'WhatsApp', email: 'e-mail' }

function ipCurto(ip: string | null): string | null {
  if (!ip) return null
  const p = ip.split('.')
  return p.length === 4 ? `${p[0]}.xx.xx.${p[3]}` : ip.replace(/:[^:]+:[^:]+:/, ':…:')
}

/** Local para mostrar: cidade se houver, senão coordenadas. */
export function localDoEnvelope(eventos: EventoLinha[]): string | null {
  const l = [...eventos].reverse().find((e) => e.tipo === 'localizacao')
  if (!l || l.dados.negado) return null
  const d = l.dados as { cidade?: string; lat?: number; lng?: number }
  if (d.cidade) return d.cidade
  return typeof d.lat === 'number' && typeof d.lng === 'number'
    ? coordenadasTexto(d.lat, d.lng)
    : null
}

/** Linha do tempo legível (tela do escritório e certificado). */
export function textoDoEvento(e: EventoLinha, local: string | null): string | null {
  const d = e.dados as Record<string, string | undefined>
  switch (e.tipo) {
    case 'enviado':
      return d.canal === 'whatsapp' ? 'Enviado pelo WhatsApp' : 'Link criado pelo escritório'
    case 'reenviado':
      return d.canal === 'whatsapp' ? 'Link reenviado pelo WhatsApp' : 'Novo link criado'
    case 'aberto':
      return ['Link aberto', aparelhoDoUserAgent(e.user_agent)].filter(Boolean).join(' · ')
    case 'aceite':
      return 'Leu o documento e aceitou assinar'
    case 'codigo_enviado':
      return `Código enviado (${ROTULO_CANAL[d.canal ?? ''] ?? d.canal})`
    case 'codigo_validado':
      return `Código confirmado (${ROTULO_CANAL[d.canal ?? ''] ?? d.canal})`
    case 'codigo_invalido':
      return 'Código errado digitado'
    case 'selfie':
      return 'Selfie registrada'
    case 'nome':
      return d.desenho ? 'Assinatura desenhada' : 'Nome digitado'
    case 'localizacao':
      return (e.dados as { negado?: boolean }).negado ? 'Localização não permitida' : null
    case 'concluido':
      return ['Assinado', ipCurto(e.ip) && `IP ${ipCurto(e.ip)}`, local].filter(Boolean).join(' · ')
    case 'escritorio_assinou':
      return `Assinado pelo escritório · ${d.usuario ?? ''}`.trim()
    case 'cancelado':
      return 'Cancelado pelo escritório'
    default:
      return null
  }
}

// ---------------------------------------------------------------- estado público

export interface EstadoPublico {
  escritorio: { nome: string; sigla: string; cor: string; logo: string | null }
  documento: { titulo: string }
  signatario: { nome: string }
  passo: Passo | 'expirado' | 'cancelado'
  passos: string[]
  opcoes: OpcoesEnvelope
  destino: { whatsapp: string | null; email: string | null }
  emailDisponivel: boolean
  codigo: { enviadoEm: string | null; esperaS: number; canal: string | null }
  resumo: { codigo: string | null; selfie: boolean; local: string | null; nome: string | null }
  assinadoEm: string | null
  codigoVerificacao: string | null
  /** PDF final (com certificado) pronto para baixar. */
  pdfAssinado: boolean
}

export function estadoPublico(env: EnvelopeCompleto): EstadoPublico {
  const tipos = env.eventos.map((e) => e.tipo)
  const passo = passoAtual(env.opcoes, tipos, env.status, new Date(env.expira_em))
  const ultimoCodigo = [...env.eventos].reverse().find((e) => e.tipo === 'codigo_enviado')
  const validado = env.eventos.find((e) => e.tipo === 'codigo_validado')
  const nome = [...env.eventos].reverse().find((e) => e.tipo === 'nome')
  const enviadoEm = env.codigo_enviado_em
  const espera = enviadoEm
    ? Math.max(
        0,
        ESPERA_REENVIO_S - Math.floor((Date.now() - new Date(enviadoEm).getTime()) / 1000),
      )
    : 0
  const concluido = env.eventos.find((e) => e.tipo === 'concluido')
  return {
    escritorio: {
      nome: env.conta.nome,
      sigla: siglaDaConta(env.conta.nome),
      cor: tema(env.conta.cor_marca).marca,
      logo: env.conta.logo,
    },
    documento: { titulo: env.documento.titulo ?? 'Documento' },
    signatario: { nome: env.nome_signatario },
    passo,
    passos: passosDoEnvio(env.opcoes),
    opcoes: env.opcoes,
    destino: {
      whatsapp: env.opcoes.whatsapp ? mascararTelefone(env.numero_whatsapp) : null,
      email: env.opcoes.email ? mascararEmail(env.email) : null,
    },
    emailDisponivel: env.opcoes.email && Boolean(env.email) && emailConfigurado(),
    codigo: {
      enviadoEm,
      esperaS: espera,
      canal: (ultimoCodigo?.dados.canal as string | undefined) ?? null,
    },
    resumo: {
      codigo: validado ? (ROTULO_CANAL[validado.dados.canal as string] ?? null) : null,
      selfie: tipos.includes('selfie'),
      local: localDoEnvelope(env.eventos),
      nome: (nome?.dados.nome as string | undefined) ?? null,
    },
    assinadoEm: concluido?.ocorrido_em ?? null,
    codigoVerificacao: passo === 'pronto' ? env.codigo_verificacao : null,
    pdfAssinado: env.status === 'assinado',
  }
}

// ---------------------------------------------------------------- finalização

/**
 * Última assinatura feita: monta o PDF com o certificado, grava cifrado, manda a cópia ao
 * cliente pelo WhatsApp (antes de gravar a evidência, que não aceita UPDATE) e marca assinado.
 * Sempre com service_role (`sv`).
 */
export async function finalizar(sv: Supabase, req: Request, envelopeId: string): Promise<void> {
  const env = await carregarEnvelope(sv, envelopeId)
  if (!env) throw new ApiError('NAO_ENCONTRADO', 'Envelope não encontrado.')
  const original = await lerArquivo(sv, idDoArquivo(env.documento.caminho_pdf))
  if (sha256(original.bytes) !== env.documento.sha256)
    throw new ApiError('ERRO_INTERNO', 'O documento original não confere com o hash gravado.')
  const selfie = await arquivoDoEnvelope(sv, env.id, 'selfie')
  const desenho = await arquivoDoEnvelope(sv, env.id, 'desenho')
  const local = localDoEnvelope(env.eventos)
  const eventos: EventoCertificado[] = env.eventos
    .map((e) => ({ em: new Date(e.ocorrido_em), texto: textoDoEvento(e, local) }))
    .filter((e): e is EventoCertificado => Boolean(e.texto))
  const enviado = env.eventos.find((e) => e.tipo === 'enviado')
  const validado = env.eventos.find((e) => e.tipo === 'codigo_validado')
  const nome = [...env.eventos].reverse().find((e) => e.tipo === 'nome')
  const aberto = env.eventos.find((e) => e.tipo === 'aberto')
  const concluido = env.eventos.find((e) => e.tipo === 'concluido')
  const escritorio = env.eventos.find((e) => e.tipo === 'escritorio_assinou')
  const ident = [
    validado &&
      (validado.dados.canal === 'whatsapp'
        ? `Código WhatsApp ${mascararTelefone(env.numero_whatsapp) ?? ''}`.trim()
        : `Código e-mail ${mascararEmail(env.email) ?? ''}`.trim()),
    selfie && 'selfie',
  ]
    .filter(Boolean)
    .join(' · ')
  const t = tema(env.conta.cor_marca)
  const ultimo = env.eventos[env.eventos.length - 1]!
  const final = await anexarCertificado(
    original.bytes,
    {
      escritorio: env.conta.nome,
      sigla: siglaDaConta(env.conta.nome),
      cor: t.marca,
      fuso: env.conta.fuso_horario,
      documento: `${env.documento.titulo ?? 'Documento'} — ${env.nome_signatario}`,
      codigo: env.codigo_verificacao,
      hashOriginal: env.documento.sha256,
      hashCadeia: ultimo.hash,
      urlVerificacao: linkVerificacao(req, env.codigo_verificacao),
      assinante: {
        nome: env.nome_signatario,
        nomeDigitado: (nome?.dados.nome as string) ?? env.nome_signatario,
        cpf: (enviado?.dados.cpfMascarado as string | undefined) ?? null,
        identificacao: ident || 'Link de uso único',
        aparelho: aparelhoDoUserAgent(concluido?.user_agent ?? aberto?.user_agent),
        local,
      },
      selfieJpeg: selfie?.bytes ?? null,
      desenhoPng: desenho?.bytes ?? null,
      escritorioAssinou: escritorio
        ? { nome: String(escritorio.dados.usuario ?? ''), em: new Date(escritorio.ocorrido_em) }
        : null,
      eventos,
    },
    new Date(concluido?.ocorrido_em ?? Date.now()),
  )
  const idFinal = await gravarArquivo(
    sv,
    env.conta_id,
    env.id,
    'assinado',
    'application/pdf',
    final,
  )
  const nomeArquivo = `${(env.documento.titulo ?? 'documento').replace(/[^\p{L}\p{N} -]/gu, '')} - assinado.pdf`
  const mandou =
    env.numero_whatsapp && env.opcoes.whatsapp
      ? await enviarPdfWhatsapp(
          env.numero_whatsapp,
          final,
          nomeArquivo,
          `Pronto! Segue o ${env.documento.titulo ?? 'documento'} assinado. Código de verificação: ${env.codigo_verificacao}`,
        )
      : false
  const agora = new Date()
  checar(
    await sv.from('evidencia_final').insert({
      conta_id: env.conta_id,
      envelope_id: env.id,
      caminho_pdf_assinado: `arquivo:${idFinal}`,
      sha256_final: sha256(final),
      manifesto: {
        codigo: env.codigo_verificacao,
        documento: { titulo: env.documento.titulo, sha256: env.documento.sha256 },
        eventos: env.eventos.map((e) => ({ tipo: e.tipo, em: e.ocorrido_em, hash: e.hash })),
        hashCadeia: ultimo.hash,
      },
      enviado_cliente_em: mandou ? agora.toISOString() : null,
      guardar_ate: new Date(agora.getTime() + 5 * 365.25 * 86_400_000).toISOString(),
    }),
  )
  checar(
    await sv
      .from('envelope')
      .update({ status: 'assinado', assinado_em: concluido?.ocorrido_em ?? agora.toISOString() })
      .eq('id', env.id)
      .eq('conta_id', env.conta_id),
  )
}
