import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import {
  MODELOS_PADRAO,
  camposDoTexto,
  mascararCpf,
  mascararEmail,
  mascararTelefone,
  preencher,
} from '@/lib/assinatura/modelos'
import {
  aparelhoDoUserAgent,
  codigoConfere,
  hashCodigo,
  normalizarCodigoVerificacao,
  novoCodigo,
  novoCodigoVerificacao,
  novoToken,
  siglaDaConta,
  tokenValido,
} from '@/lib/assinatura/seguranca'
import { OPCOES_PADRAO, passoAtual, passosDoEnvio } from '@/lib/assinatura/fluxo'
import { anexarCertificado, codigoDoPdf, gerarDocumento } from '@/lib/assinatura/pdf'

// Assinatura E22: modelos, segurança do link e do código, passos do cliente e PDF.

describe('modelos', () => {
  it('preenche os campos e lista o que falta', () => {
    const r = preencher('Eu, {nome}, CPF {cpf}, benefício {beneficio}. {nao_existe}', {
      nome: 'Maria Souza',
      beneficio: ' ',
    })
    expect(r.texto).toContain('Eu, Maria Souza, CPF ____')
    expect(r.texto).toContain('{nao_existe}')
    expect(r.faltando).toEqual(['cpf', 'beneficio'])
  })

  it('os modelos padrão usam só campos conhecidos e avisam que são exemplo', () => {
    for (const m of Object.values(MODELOS_PADRAO)) {
      expect(m.conteudo).toContain('MODELO DE EXEMPLO')
      expect(camposDoTexto(m.conteudo)).toContain('nome')
    }
    expect(MODELOS_PADRAO.contrato.exigeEscritorio).toBe(true)
    expect(MODELOS_PADRAO.procuracao.exigeEscritorio).toBe(false)
  })

  it('máscaras de CPF, telefone e e-mail', () => {
    expect(mascararCpf('123.482.317-00')).toBe('•••.482.317-••')
    expect(mascararCpf('123')).toBeNull()
    expect(mascararTelefone('5592991234471')).toBe('(92) •••••-4471')
    expect(mascararEmail('maria@gmail.com')).toBe('ma•••@gmail.com')
  })
})

describe('segurança', () => {
  it('token aleatório; só o hash vai para o banco', () => {
    const a = novoToken()
    const b = novoToken()
    expect(a.token).not.toBe(b.token)
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(tokenValido(a.token)).toBe(true)
    expect(tokenValido("x' or 1=1")).toBe(false)
  })

  it('código de 6 números confere só no próprio envelope', () => {
    const c = novoCodigo()
    expect(c).toMatch(/^\d{6}$/)
    const h = hashCodigo('env-1', c)
    expect(codigoConfere('env-1', c, h)).toBe(true)
    expect(codigoConfere('env-2', c, h)).toBe(false)
    expect(codigoConfere('env-1', 'abc', h)).toBe(false)
    expect(codigoConfere('env-1', c, null)).toBe(false)
  })

  it('código de verificação com a sigla da conta', () => {
    expect(siglaDaConta('ColaresJur Advocacia')).toBe('CJ')
    expect(siglaDaConta('escritório silva')).toBe('ES')
    const c = novoCodigoVerificacao('CJ')
    expect(c).toMatch(/^CJ-[2-9A-Z]{4}-[2-9A-Z]{4}$/)
    expect(normalizarCodigoVerificacao(c.toLowerCase().replace(/-/g, ' '))).toBe(c)
    expect(normalizarCodigoVerificacao('xx')).toBeNull()
  })

  it('aparelho a partir do user agent', () => {
    expect(
      aparelhoDoUserAgent(
        'Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Android 14 · Chrome 131')
  })
})

describe('passos do cliente', () => {
  const futuro = new Date(Date.now() + 86_400_000)
  it('segue a ordem ler → código → selfie → nome → revisar → pronto', () => {
    const o = OPCOES_PADRAO
    expect(passosDoEnvio(o)).toEqual(['ler', 'codigo', 'selfie', 'nome', 'revisar'])
    expect(passoAtual(o, ['enviado', 'aberto'], 'aberto', futuro)).toBe('ler')
    expect(passoAtual(o, ['aceite'], 'aberto', futuro)).toBe('codigo')
    expect(passoAtual(o, ['aceite', 'codigo_validado'], 'aberto', futuro)).toBe('selfie')
    expect(passoAtual(o, ['aceite', 'codigo_validado', 'selfie'], 'aberto', futuro)).toBe('nome')
    expect(passoAtual(o, ['aceite', 'codigo_validado', 'selfie', 'nome'], 'aberto', futuro)).toBe(
      'revisar',
    )
    expect(passoAtual(o, ['concluido'], 'aguardando_escritorio', futuro)).toBe('pronto')
  })

  it('sem selfie e sem código, pula esses passos; link vencido e cancelado encerram', () => {
    const o = { ...OPCOES_PADRAO, whatsapp: false, email: false, selfie: false }
    expect(passosDoEnvio(o)).toEqual(['ler', 'nome', 'revisar'])
    expect(passoAtual(o, ['aceite'], 'aberto', futuro)).toBe('nome')
    expect(passoAtual(o, [], 'enviado', new Date(Date.now() - 1000))).toBe('expirado')
    expect(passoAtual(o, ['cancelado'], 'cancelado', futuro)).toBe('cancelado')
  })
})

describe('PDF', () => {
  it('gera o documento com o código nas palavras-chave e anexa o certificado', async () => {
    const original = await gerarDocumento({
      titulo: 'Procuração',
      texto: 'OUTORGANTE: Maria Souza.\n\nPoderes: os da cláusula ad judicia. 🙂',
      escritorio: 'ColaresJur Advocacia',
      codigo: 'CJ-7K4Q-92XM',
      cor: '#7c3aed',
      assinantes: ['OUTORGANTE: Maria Souza'],
      criadoEm: new Date('2026-12-27T12:00:00Z'),
    })
    expect(await codigoDoPdf(original)).toBe('CJ-7K4Q-92XM')
    const final = await anexarCertificado(original, {
      escritorio: 'ColaresJur Advocacia',
      sigla: 'CJ',
      cor: '#7c3aed',
      fuso: 'America/Manaus',
      documento: 'Procuração — Maria Souza',
      codigo: 'CJ-7K4Q-92XM',
      hashOriginal: 'a'.repeat(64),
      hashCadeia: 'b'.repeat(64),
      urlVerificacao: 'https://crm.exemplo.com.br/verificar?codigo=CJ-7K4Q-92XM',
      assinante: {
        nome: 'Maria Souza',
        nomeDigitado: 'Maria Souza',
        cpf: '•••.482.317-••',
        identificacao: 'Código WhatsApp',
        aparelho: 'Android 14 · Chrome 131',
        local: null,
      },
      eventos: [{ em: new Date('2026-12-27T14:02:11Z'), texto: 'Enviado pelo WhatsApp' }],
    })
    const lido = await PDFDocument.load(final)
    expect(lido.getPageCount()).toBe(2)
    expect(await codigoDoPdf(final)).toBe('CJ-7K4Q-92XM')
  })

  it('PDF qualquer não tem código', async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage()
    expect(await codigoDoPdf(await pdf.save())).toBeNull()
    expect(await codigoDoPdf(new Uint8Array([1, 2, 3]))).toBeNull()
  })
})
