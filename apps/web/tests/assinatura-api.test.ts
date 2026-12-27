import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { GET as listarModelos } from '@/app/api/v1/assinaturas/modelos/route'
import { PUT as salvarModelo } from '@/app/api/v1/assinaturas/modelos/[tipo]/route'
import { GET as previa } from '@/app/api/v1/assinaturas/previa/route'
import { GET as listar, POST as criar } from '@/app/api/v1/assinaturas/envelopes/route'
import { GET as detalhe } from '@/app/api/v1/assinaturas/envelopes/[id]/route'
import { POST as assinarEscritorio } from '@/app/api/v1/assinaturas/envelopes/[id]/assinar/route'
import { GET as baixarPdf } from '@/app/api/v1/assinaturas/envelopes/[id]/pdf/route'
import { GET as estado, POST as acao } from '@/app/api/publico/assinatura/[token]/route'
import { POST as verificar } from '@/app/api/publico/verificar/route'
import { cadastrar, chamar, membroDe, sql, type Usuario } from './apoio'

// Assinatura E22, de ponta a ponta: escritório envia, cliente assina pelo link (código no
// WhatsApp, selfie, nome, localização), escritório assina, PDF com certificado e verificação.

process.env.DADOS_SENSIVEIS_CHAVE ??= 'chave-de-teste-assinatura'
process.env.EVOLUTION_URL = 'http://evolution.teste'
process.env.EVOLUTION_API_KEY = 'x'
process.env.DOMINIO_CRM = 'crm.teste.local'
process.env.GEOCODIFICACAO_URL = ''

// Mensagens que a "Evolution" recebeu (o resto do fetch segue para o Supabase local).
const mensagens: { numero: string; texto?: string; arquivo?: string }[] = []
const fetchReal = globalThis.fetch
vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
  const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
  if (u.startsWith('http://evolution.teste')) {
    const b = JSON.parse(String(init?.body ?? '{}'))
    mensagens.push({ numero: b.number, texto: b.text ?? b.caption, arquivo: b.fileName })
    return Response.json({ key: { id: `msg-${mensagens.length}` } })
  }
  return fetchReal(url, init)
})

// 1x1 JPEG e 1x1 PNG válidos.
const JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k='
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

let dono: Usuario
let membro: Usuario
let negocioId: string
let contatoId: string

beforeAll(async () => {
  dono = await cadastrar('dono-assin')
  membro = await membroDe(dono, 'membro-assin')
  const c = await chamar(criarContato, {
    token: dono.token,
    body: {
      nome: 'Maria Souza',
      email: 'maria@teste.local',
      telefones: [{ numero: '(92) 99123-4471', principal: true }],
    },
  })
  contatoId = c.body.id
  negocioId = (await chamar(criarNegocio, { token: dono.token, body: { contatoId } })).body.id
})

afterAll(async () => {
  // Evidências não aceitam DELETE: a limpeza desliga os bloqueios só nesta transação.
  await sql.begin(async (tx) => {
    await tx`lock table conta in share row exclusive mode`
    for (const [t, g] of [
      ['evento_assinatura', 'trg_evento_assinatura_imutavel'],
      ['evidencia_final', 'trg_evidencia_final_imutavel'],
      ['documento_assinavel', 'trg_documento_assinavel_imutavel'],
      ['arquivo_assinatura', 'trg_arquivo_assinatura_imutavel'],
    ] as const) {
      await tx`alter table ${tx(t)} disable trigger ${tx(g)}`
    }
    await tx`delete from conta where id = ${dono.contaId}`
    for (const [t, g] of [
      ['evento_assinatura', 'trg_evento_assinatura_imutavel'],
      ['evidencia_final', 'trg_evidencia_final_imutavel'],
      ['documento_assinavel', 'trg_documento_assinavel_imutavel'],
      ['arquivo_assinatura', 'trg_arquivo_assinatura_imutavel'],
    ] as const) {
      await tx`alter table ${tx(t)} enable trigger ${tx(g)}`
    }
  })
  await sql`delete from auth.users where id in (${dono.id}, ${membro.id})`
  await sql.end()
  vi.unstubAllGlobals()
})

const passo = (token: string, body: Record<string, unknown>) =>
  chamar(acao, {
    params: { token },
    body,
    headers: {
      'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile',
      'x-forwarded-for': '189.10.20.24',
    },
  })

describe('modelos', () => {
  it('lista os três padrões; membro não edita; admin salva nova versão', async () => {
    const l = await chamar(listarModelos, { token: membro.token })
    expect(l.body.data.map((m: { tipo: string }) => m.tipo)).toEqual([
      'contrato',
      'procuracao',
      'declaracao',
    ])
    expect(l.body.data[0].padrao).toBe(true)
    const negado = await chamar(salvarModelo, {
      token: membro.token,
      method: 'PUT',
      params: { tipo: 'declaracao' },
      body: {
        nome: 'Declaração',
        conteudo: 'Eu, {nome}, declaro o que for preciso.',
        exigeEscritorio: false,
      },
    })
    expect(negado.status).toBe(403)
    const ok = await chamar(salvarModelo, {
      token: dono.token,
      method: 'PUT',
      params: { tipo: 'declaracao' },
      body: {
        nome: 'Declaração simples',
        conteudo: 'Eu, {nome}, declaro o que for preciso. {data}.',
        exigeEscritorio: false,
      },
    })
    expect(ok.status).toBe(200)
    expect(ok.body).toMatchObject({ padrao: false, versao: 1, nome: 'Declaração simples' })
  })
})

describe('envio e assinatura do contrato', () => {
  let envelopeId: string
  let token: string

  it('prévia mostra o que falta; envio sem os campos dá 400', async () => {
    const p = await chamar(previa, { token: membro.token, query: { negocioId, tipo: 'contrato' } })
    expect(p.status).toBe(200)
    expect(p.body.faltando.map((f: { campo: string }) => f.campo)).toEqual(
      expect.arrayContaining(['cpf', 'endereco', 'honorarios']),
    )
    expect(p.body.contato.whatsapp).toBe('5592991234471')
    const r = await chamar(criar, { token: membro.token, body: { negocioId, tipo: 'contrato' } })
    expect(r.status).toBe(400)
  })

  it('envia pela Deyzi com o link', async () => {
    const r = await chamar(criar, {
      token: membro.token,
      body: {
        negocioId,
        tipo: 'contrato',
        campos: {
          cpf: '12348231700',
          endereco: 'Rua A, 1',
          honorarios: 'conforme combinado',
          cidade: 'Manaus',
        },
      },
    })
    expect(r.status).toBe(201)
    expect(r.body.enviadoPor).toBe('whatsapp')
    expect(r.body.link).toMatch(/^https:\/\/crm\.teste\.local\/a\//)
    envelopeId = r.body.id
    token = r.body.link.split('/a/')[1]
    expect(mensagens.at(-1)?.texto).toContain(r.body.link)
    // O CPF não fica em texto aberto em lugar nenhum: nem no evento, nem no arquivo.
    const [ev] = await sql<{ dados: Record<string, unknown> }[]>`
      select dados from evento_assinatura where envelope_id = ${envelopeId} and tipo = 'enviado'
    `
    expect(ev!.dados.cpfMascarado).toBe('•••.482.317-••')
    const [arq] = await sql<{ conteudo_cifrado: string }[]>`
      select conteudo_cifrado from arquivo_assinatura where envelope_id = ${envelopeId}
    `
    expect(arq!.conteudo_cifrado).toContain('BEGIN PGP MESSAGE')
  })

  it('cliente segue os passos: ler, código, selfie, nome e local, assinar', async () => {
    let e = await chamar(estado, { params: { token } })
    expect(e.body.passo).toBe('ler')
    expect(e.body.destino.whatsapp).toBe('(92) •••••-4471')
    await passo(token, { acao: 'abrir' })
    // Pular etapa não pode.
    expect((await passo(token, { acao: 'assinar' })).status).toBe(409)
    e = await passo(token, { acao: 'aceitar' })
    expect(e.body.passo).toBe('codigo')

    await passo(token, { acao: 'enviar_codigo', canal: 'whatsapp' })
    const codigo = mensagens.at(-1)!.texto!.match(/^(\d{6})/)![1]!
    const errado = await passo(token, {
      acao: 'validar_codigo',
      codigo: codigo === '000000' ? '111111' : '000000',
    })
    expect(errado.status).toBe(400)
    expect(errado.body.error.message).toContain('Restam 4')
    expect((await passo(token, { acao: 'enviar_codigo', canal: 'whatsapp' })).status).toBe(429)
    e = await passo(token, { acao: 'validar_codigo', codigo })
    expect(e.body.passo).toBe('selfie')

    e = await passo(token, { acao: 'selfie', imagem: JPEG })
    expect(e.body.passo).toBe('nome')
    e = await passo(token, {
      acao: 'nome',
      nome: 'Maria Souza',
      desenho: PNG,
      localizacao: { lat: -3.1019, lng: -60.026, precisao: 20 },
    })
    expect(e.body.passo).toBe('revisar')
    expect(e.body.resumo).toMatchObject({
      codigo: 'WhatsApp',
      selfie: true,
      local: '-3,10 / -60,03',
    })

    e = await passo(token, { acao: 'assinar' })
    expect(e.status).toBe(200)
    expect(e.body.passo).toBe('pronto')
    const d = await chamar(detalhe, { token: membro.token, params: { id: envelopeId } })
    expect(d.body.status).toBe('aguardando_escritorio')
    expect(d.body.rotulo.texto).toBe('Falta o escritório')
  })

  it('escritório assina, PDF final tem a página de evidências e a verificação confere', async () => {
    const r = await chamar(assinarEscritorio, {
      token: dono.token,
      params: { id: envelopeId },
      body: {},
    })
    expect(r.status).toBe(200)
    expect(r.body.status).toBe('assinado')
    expect(mensagens.at(-1)?.arquivo).toContain('assinado.pdf')

    const res = await baixarPdf(
      new Request('http://localhost/x', { headers: { authorization: `Bearer ${dono.token}` } }),
      { params: Promise.resolve({ id: envelopeId }) },
    )
    expect(res.headers.get('content-type')).toBe('application/pdf')
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2)

    const integro = await verificar(
      new Request('http://localhost/x', {
        method: 'POST',
        headers: { 'content-type': 'application/pdf' },
        body: bytes,
      }),
      { params: Promise.resolve({}) },
    )
    const v = await integro.json()
    expect(v).toMatchObject({ encontrado: true, integro: true, cadeiaIntegra: true })
    expect(v.assinaturas).toHaveLength(2)

    // PDF mexido (um byte a mais no fim): o código ainda aparece, mas não confere.
    const mexido = new Uint8Array([...bytes, 0x0a])
    const alterado = await (
      await verificar(
        new Request('http://localhost/x', {
          method: 'POST',
          headers: { 'content-type': 'application/pdf' },
          body: mexido,
        }),
        { params: Promise.resolve({}) },
      )
    ).json()
    expect(alterado).toMatchObject({ encontrado: true, integro: false })

    const porCodigo = await chamar(verificar, { body: { codigo: d2(v.codigo) } })
    expect(porCodigo.body).toMatchObject({ encontrado: true, integro: null })
    const l = await chamar(listar, { token: membro.token, query: { contatoId } })
    expect(l.body.data[0].status).toBe('assinado')
  })

  it('link de outra pessoa ou lixo não abre nada', async () => {
    const r = await chamar(estado, { params: { token: 'x'.repeat(43) } })
    expect(r.status).toBe(404)
    const r2 = await chamar(estado, { params: { token: "' or 1=1 --" } })
    expect(r2.status).toBe(404)
  })
})

/** O código em minúsculas e sem traço também vale. */
function d2(c: string) {
  return c.toLowerCase().replace(/-/g, ' ')
}
