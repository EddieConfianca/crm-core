// PDF do documento e página "Certificado de evidências" (E9), no desenho da prancha
// "Assinatura · certificado e verificação" do canvas. Puro (sem banco): recebe dados, devolve bytes.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import QRCode from 'qrcode'

const A4: [number, number] = [595.28, 841.89]
const MARGEM = 56
const GRAFITE = rgb(0x12 / 255, 0x12 / 255, 0x16 / 255)
const CINZA = rgb(0x6b / 255, 0x6a / 255, 0x75 / 255)
const LINHA = rgb(0xf1 / 255, 0xf0 / 255, 0xf5 / 255)
const FUNDO = rgb(0xf7 / 255, 0xf6 / 255, 0xfa / 255)
const BORDA = rgb(0xe7 / 255, 0xe6 / 255, 0xec / 255)

export const PALAVRA_CHAVE = 'crm-assinatura'

function corPdf(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/** Troca o que a fonte padrão do PDF não escreve (emoji, etc.) por um espaço. */
function seguro(fonte: PDFFont, texto: string): string {
  let r = ''
  for (const ch of texto.replace(/\r/g, '')) {
    if (ch === '\n') {
      r += ch
      continue
    }
    try {
      fonte.encodeText(ch)
      r += ch
    } catch {
      r += ch === '\t' ? '  ' : ' '
    }
  }
  return r
}

function quebrar(fonte: PDFFont, texto: string, tamanho: number, largura: number): string[] {
  const linhas: string[] = []
  for (const paragrafo of seguro(fonte, texto).split('\n')) {
    if (!paragrafo.trim()) {
      linhas.push('')
      continue
    }
    let atual = ''
    for (const palavra of paragrafo.split(/\s+/)) {
      const teste = atual ? `${atual} ${palavra}` : palavra
      if (fonte.widthOfTextAtSize(teste, tamanho) <= largura) atual = teste
      else {
        if (atual) linhas.push(atual)
        atual = palavra
      }
    }
    if (atual) linhas.push(atual)
  }
  return linhas
}

function marcar(pdf: PDFDocument, codigo: string, titulo: string, escritorio: string) {
  pdf.setTitle(titulo)
  pdf.setAuthor(escritorio)
  pdf.setSubject(`Código de verificação ${codigo}`)
  pdf.setKeywords([PALAVRA_CHAVE, codigo])
  pdf.setProducer('CRM Jurídico')
  pdf.setCreator('CRM Jurídico')
}

/** Lê o código de verificação gravado no PDF (palavras-chave), se houver. */
export async function codigoDoPdf(bytes: Uint8Array): Promise<string | null> {
  try {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
    const palavras = pdf.getKeywords() ?? ''
    const m = palavras.match(/\b([A-Z]{2}-[A-Z0-9]{4}-[A-Z0-9]{4})\b/)
    return m?.[1] ?? null
  } catch {
    return null
  }
}

export interface DadosDocumento {
  titulo: string
  texto: string
  escritorio: string
  codigo: string
  cor: string
  /** Quem assina (linhas no fim): "CONTRATANTE: Maria Souza". */
  assinantes?: string[]
  /** Data fixa: o mesmo conteúdo gera o mesmo PDF (testes). */
  criadoEm?: Date
}

/** Documento para assinar: cabeçalho do escritório, título, texto e rodapé com o código. */
export async function gerarDocumento(d: DadosDocumento): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  marcar(pdf, d.codigo, d.titulo, d.escritorio)
  const quando = d.criadoEm ?? new Date()
  pdf.setCreationDate(quando)
  pdf.setModificationDate(quando)
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold)
  const marca = corPdf(d.cor)
  const largura = A4[0] - MARGEM * 2
  const TAM = 11
  const ENTRE = 16

  let pagina: PDFPage = pdf.addPage(A4)
  let y = A4[1] - MARGEM
  const cabecalho = (p: PDFPage) => {
    p.drawRectangle({ x: MARGEM, y: A4[1] - MARGEM - 4, width: 4, height: 18, color: marca })
    p.drawText(seguro(negrito, d.escritorio), {
      x: MARGEM + 12,
      y: A4[1] - MARGEM,
      size: 11,
      font: negrito,
      color: GRAFITE,
    })
  }
  cabecalho(pagina)
  y -= 52
  for (const l of quebrar(negrito, d.titulo.toUpperCase(), 15, largura)) {
    pagina.drawText(l, { x: MARGEM, y, size: 15, font: negrito, color: GRAFITE })
    y -= 22
  }
  y -= 10
  for (const linha of quebrar(normal, d.texto, TAM, largura)) {
    if (y < MARGEM + 40) {
      pagina = pdf.addPage(A4)
      cabecalho(pagina)
      y = A4[1] - MARGEM - 44
    }
    if (linha) pagina.drawText(linha, { x: MARGEM, y, size: TAM, font: normal, color: GRAFITE })
    y -= linha ? ENTRE : ENTRE * 0.6
  }

  for (const quem of d.assinantes ?? []) {
    if (y < MARGEM + 90) {
      pagina = pdf.addPage(A4)
      cabecalho(pagina)
      y = A4[1] - MARGEM - 44
    }
    y -= 36
    pagina.drawLine({
      start: { x: MARGEM, y },
      end: { x: MARGEM + 260, y },
      thickness: 0.8,
      color: CINZA,
    })
    pagina.drawText(seguro(negrito, quem), {
      x: MARGEM,
      y: y - 14,
      size: 10,
      font: negrito,
      color: GRAFITE,
    })
    pagina.drawText('Assinatura eletrônica · ver o certificado de evidências no fim', {
      x: MARGEM,
      y: y - 27,
      size: 8.5,
      font: normal,
      color: CINZA,
    })
    y -= 30
  }

  const paginas = pdf.getPages()
  paginas.forEach((p, i) => {
    const rodape = `Documento para assinatura eletrônica · código ${d.codigo} · página ${i + 1} de ${paginas.length}`
    p.drawText(seguro(normal, rodape), { x: MARGEM, y: 32, size: 8, font: normal, color: CINZA })
  })
  return pdf.save({ useObjectStreams: false })
}

export interface EventoCertificado {
  em: Date
  texto: string
}

export interface DadosCertificado {
  escritorio: string
  sigla: string
  cor: string
  fuso: string
  documento: string
  codigo: string
  hashOriginal: string
  hashCadeia: string
  urlVerificacao: string
  assinante: {
    nome: string
    nomeDigitado: string
    cpf: string | null
    identificacao: string
    aparelho: string | null
    local: string | null
  }
  selfieJpeg?: Uint8Array | null
  desenhoPng?: Uint8Array | null
  escritorioAssinou?: { nome: string; em: Date } | null
  eventos: EventoCertificado[]
  carimboTempo?: string | null
}

function hora(d: Date, fuso: string): string {
  const p = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${v('day')}/${v('month')}/${v('year')} ${v('hour')}:${v('minute')}:${v('second')}`
}

/** Nome do fuso para o título da linha do tempo: "America/Manaus" → "Manaus". */
function nomeFuso(fuso: string): string {
  return (fuso.split('/').pop() ?? fuso).replace(/_/g, ' ')
}

/** Encurta o hash para caber na linha: 9f2c41e0b7…a83d55c1 */
export function hashCurto(h: string): string {
  return h.length > 24 ? `${h.slice(0, 10)}…${h.slice(-8)}` : h
}

/** Junta o documento original e a página de evidências no fim. */
export async function anexarCertificado(
  original: Uint8Array,
  c: DadosCertificado,
  assinadoEm = new Date(),
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(original, { updateMetadata: false })
  marcar(pdf, c.codigo, c.documento, c.escritorio)
  pdf.setModificationDate(assinadoEm)
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold)
  const italico = await pdf.embedFont(StandardFonts.HelveticaOblique)
  const mono = await pdf.embedFont(StandardFonts.Courier)
  const marca = corPdf(c.cor)
  const p = pdf.addPage(A4)
  const total = pdf.getPageCount()
  const L = 48
  const R = A4[0] - 48
  let y = A4[1] - 48

  // Cabeçalho: selo da conta, título, QR do link de verificação.
  const qr = await pdf.embedPng(
    await QRCode.toBuffer(c.urlVerificacao, {
      type: 'png',
      margin: 1,
      width: 260,
      errorCorrectionLevel: 'M',
    }),
  )
  p.drawRectangle({
    x: R - 84,
    y: y - 84,
    width: 84,
    height: 84,
    borderColor: BORDA,
    borderWidth: 1,
    color: rgb(1, 1, 1),
  })
  p.drawImage(qr, { x: R - 80, y: y - 80, width: 76, height: 76 })
  p.drawRectangle({ x: L, y: y - 46, width: 30, height: 30, color: marca })
  const sw = negrito.widthOfTextAtSize(c.sigla, 12)
  p.drawText(c.sigla, {
    x: L + 15 - sw / 2,
    y: y - 35,
    size: 12,
    font: negrito,
    color: rgb(1, 1, 1),
  })
  p.drawText('Certificado de evidências', {
    x: L + 42,
    y: y - 28,
    size: 16,
    font: negrito,
    color: GRAFITE,
  })
  p.drawText(seguro(normal, `Página ${total} de ${total} · anexada ao documento assinado`), {
    x: L + 42,
    y: y - 42,
    size: 9,
    font: normal,
    color: CINZA,
  })
  y -= 96
  p.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 1.6, color: GRAFITE })
  y -= 22

  const secao = (t: string) => {
    p.drawText(t, { x: L, y, size: 9.5, font: negrito, color: CINZA })
    y -= 9
  }
  const kv = (
    x0: number,
    chave: string,
    valor: string,
    opts: { monoValor?: boolean; largChave?: number } = {},
  ) => {
    const lc = opts.largChave ?? 130
    p.drawLine({ start: { x: x0, y }, end: { x: R, y }, thickness: 0.6, color: LINHA })
    y -= 16
    p.drawText(seguro(normal, chave), { x: x0, y, size: 10, font: normal, color: CINZA })
    const f = opts.monoValor ? mono : negrito
    const linhas = quebrar(f, valor, opts.monoValor ? 8.5 : 10, R - x0 - lc)
    linhas.forEach((l, i) => {
      p.drawText(l, {
        x: x0 + lc,
        y: y - i * 12,
        size: opts.monoValor ? 8.5 : 10,
        font: f,
        color: GRAFITE,
      })
    })
    y -= 7 + (linhas.length - 1) * 12
  }

  secao('DOCUMENTO')
  kv(L, 'Nome', c.documento)
  kv(L, 'Código', c.codigo)
  kv(L, 'Hash do original (SHA-256)', c.hashOriginal, { monoValor: true })
  kv(L, 'Hash das evidências', c.hashCadeia, { monoValor: true })
  kv(L, 'Tipo', 'Assinatura eletrônica avançada · Lei 14.063/2020')
  y -= 14

  secao('ASSINANTE')
  const topo = y
  const fotoX = L
  const fotoL = 84
  const fotoA = 104
  if (c.selfieJpeg) {
    try {
      const img = await pdf.embedJpg(c.selfieJpeg)
      const esc = Math.max(fotoL / img.width, fotoA / img.height)
      const w = img.width * esc
      const h = img.height * esc
      p.drawRectangle({ x: fotoX, y: topo - fotoA - 4, width: fotoL, height: fotoA, color: FUNDO })
      p.drawImage(img, {
        x: fotoX + (fotoL - w) / 2,
        y: topo - 4 - fotoA + (fotoA - h) / 2,
        width: w,
        height: h,
      })
      // Moldura branca por cima das sobras do recorte.
      p.drawRectangle({
        x: fotoX,
        y: topo - fotoA - 4,
        width: fotoL,
        height: fotoA,
        borderColor: BORDA,
        borderWidth: 1,
      })
    } catch {
      p.drawRectangle({ x: fotoX, y: topo - fotoA - 4, width: fotoL, height: fotoA, color: FUNDO })
    }
  } else {
    p.drawRectangle({ x: fotoX, y: topo - fotoA - 4, width: fotoL, height: fotoA, color: FUNDO })
    p.drawText('sem selfie', { x: fotoX + 14, y: topo - 52, size: 8, font: normal, color: CINZA })
  }
  const x2 = L + fotoL + 14
  kv(x2, 'Nome', c.assinante.nome, { largChave: 100 })
  if (c.assinante.cpf) kv(x2, 'CPF', c.assinante.cpf, { largChave: 100 })
  kv(x2, 'Identificação', c.assinante.identificacao, { largChave: 100 })
  if (c.assinante.aparelho) kv(x2, 'Aparelho', c.assinante.aparelho, { largChave: 100 })
  kv(x2, 'Local', c.assinante.local ?? 'Não informado (permissão negada)', { largChave: 100 })
  // Assinatura: desenho ou nome digitado.
  p.drawLine({ start: { x: x2, y }, end: { x: R, y }, thickness: 0.6, color: LINHA })
  y -= 16
  p.drawText('Assinatura', { x: x2, y, size: 10, font: normal, color: CINZA })
  if (c.desenhoPng) {
    try {
      const img = await pdf.embedPng(c.desenhoPng)
      const h = 26
      const w = Math.min((img.width / img.height) * h, R - x2 - 100)
      p.drawImage(img, { x: x2 + 100, y: y - 8, width: w, height: h })
      y -= 18
    } catch {
      p.drawText(seguro(italico, c.assinante.nomeDigitado), {
        x: x2 + 100,
        y,
        size: 12,
        font: italico,
        color: GRAFITE,
      })
    }
  } else {
    p.drawText(seguro(italico, c.assinante.nomeDigitado), {
      x: x2 + 100,
      y,
      size: 12,
      font: italico,
      color: GRAFITE,
    })
  }
  y = Math.min(y - 10, topo - fotoA - 16)

  if (c.escritorioAssinou) {
    y -= 4
    secao('ESCRITÓRIO')
    kv(L, 'Assinado por', `${c.escritorioAssinou.nome} · ${c.escritorio}`)
    kv(L, 'Quando', `${hora(c.escritorioAssinou.em, c.fuso)} (horário de ${nomeFuso(c.fuso)})`)
    y -= 10
  }

  secao(`LINHA DO TEMPO (HORÁRIO DE ${nomeFuso(c.fuso).toUpperCase()})`)
  y -= 6
  for (const e of c.eventos) {
    if (y < 140) break
    p.drawText(hora(e.em, c.fuso), { x: L, y, size: 9.5, font: mono, color: CINZA })
    p.drawText(seguro(normal, e.texto), { x: L + 130, y, size: 10, font: normal, color: GRAFITE })
    y -= 17
  }

  // Rodapé: como conferir.
  const linhas = quebrar(
    normal,
    `Confira em ${c.urlVerificacao.replace(/^https?:\/\//, '').replace(/\?.*$/, '')} com o código ${c.codigo} ou enviando este PDF. ` +
      'As evidências (eventos, hashes, selfie e localização) ficam guardadas pelo escritório em cadeia de hash: qualquer alteração aparece na conferência. ' +
      (c.carimboTempo ? `Carimbo de tempo: ${c.carimboTempo}. ` : '') +
      'Assinatura eletrônica avançada (Lei 14.063/2020 e MP 2.200-2/2001, art. 10, § 2º).',
    8.5,
    R - L - 24,
  ).slice(0, 6)
  const caixa = 20 + linhas.length * 11.5
  const base = 48
  p.drawRectangle({ x: L, y: base, width: R - L, height: caixa, color: FUNDO })
  linhas.forEach((l, i) => {
    p.drawText(l, {
      x: L + 12,
      y: base + caixa - 18 - i * 11.5,
      size: 8.5,
      font: normal,
      color: rgb(0x55 / 255, 0x54 / 255, 0x5e / 255),
    })
  })

  return pdf.save({ useObjectStreams: false })
}
