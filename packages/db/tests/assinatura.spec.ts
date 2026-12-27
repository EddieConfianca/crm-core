import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  SEM_PERMISSAO,
  conectar,
  criarFixture,
  erroDe,
  inserir,
  novaLinha,
  removerFixture,
  type Fixture,
  type Tx,
} from './helpers'

// Assinatura E22 (supabase/migrations/*_assinatura_regras.sql): cadeia de hash no banco, arquivos
// cifrados, modelos editáveis só por admin e eventos que o escritório pode registrar.
const sql = conectar()
let f: Fixture
let envelopeA: string
const CHAVE = 'chave-de-teste'

beforeAll(async () => {
  f = await criarFixture(sql)
  envelopeA = await inserir(sql, 'envelope', await novaLinha(sql, f, 'envelope', 'A'))
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

async function como<T>(
  quem: { uid: string } | 'service_role',
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  let r: T | undefined
  try {
    await sql.begin(async (tx) => {
      const claims =
        quem === 'service_role'
          ? { role: 'service_role' }
          : { sub: quem.uid, role: 'authenticated' }
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`
      await tx`select set_config('request.jwt.claim.sub', ${quem === 'service_role' ? '' : quem.uid}, true)`
      await tx.unsafe(
        `set local role ${quem === 'service_role' ? 'service_role' : 'authenticated'}`,
      )
      r = await fn(tx)
      throw new Rollback()
    })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
  }
  return r as T
}

const evento = (tx: Tx, tipo: string, dados: Record<string, string> = {}) =>
  tx<{ hash: string; hash_anterior: string | null }[]>`
    insert into evento_assinatura ${tx({ conta_id: f.contaA, envelope_id: envelopeA, tipo, hash: 'ignorado', ip: '10.0.0.1', user_agent: 'teste', dados: tx.json(dados) })}
    returning hash, hash_anterior
  `

describe('cadeia de hash dos eventos', () => {
  it('o banco calcula o hash e encadeia com o anterior', async () => {
    const r = await como('service_role', async (tx) => {
      const [a] = await evento(tx, 'aberto')
      const [b] = await evento(tx, 'codigo_validado', { canal: 'whatsapp' })
      const [ok] = await tx<{ ok: boolean }[]>`select assinatura_cadeia_integra(${envelopeA}) as ok`
      return { a: a!, b: b!, ok: ok!.ok }
    })
    expect(r.a.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(r.a.hash).not.toBe('ignorado')
    expect(r.b.hash_anterior).toBe(r.a.hash)
    expect(r.ok).toBe(true)
  })

  it('cadeia adulterada é detectada', async () => {
    const ok = await como('service_role', async (tx) => {
      await evento(tx, 'aberto')
      await tx.unsafe('set local role postgres')
      await tx`alter table evento_assinatura disable trigger trg_evento_assinatura_imutavel`
      await tx`update evento_assinatura set dados = '{"falso":true}' where envelope_id = ${envelopeA}`
      const [r] = await tx<{ ok: boolean }[]>`select assinatura_cadeia_integra(${envelopeA}) as ok`
      return r!.ok
    })
    expect(ok).toBe(false)
  })

  it('o escritório registra os eventos dele, mas não os do cliente', async () => {
    const r = await como({ uid: f.membroA }, async (tx) => ({
      escritorio: await erroDe(tx, (sp) => evento(sp, 'escritorio_assinou')),
      cliente: await erroDe(tx, (sp) => evento(sp, 'concluido')),
    }))
    expect(r.escritorio).toBeNull()
    expect(r.cliente?.code).toBe(SEM_PERMISSAO)
  })
})

describe('arquivos cifrados', () => {
  const base64 = Buffer.from('%PDF-1.7 teste').toString('base64')

  it('grava cifrado, guarda o sha256 e lê de volta com a chave', async () => {
    const r = await como('service_role', async (tx) => {
      const [g] = await tx<{ id: string }[]>`
        select arquivo_assinatura_gravar(${f.contaA}, ${envelopeA}, 'selfie', 'image/jpeg', ${base64}, ${CHAVE}) as id
      `
      const [linha] = await tx<{ conteudo_cifrado: string; sha256: string; tamanho: number }[]>`
        select conteudo_cifrado, sha256, tamanho from arquivo_assinatura where id = ${g!.id}
      `
      const [lido] = await tx<{ base64: string; sha256: string }[]>`
        select * from arquivo_assinatura_ler(${g!.id}, ${CHAVE})
      `
      return { linha: linha!, lido: lido! }
    })
    expect(r.linha.conteudo_cifrado).toContain('BEGIN PGP MESSAGE')
    expect(r.linha.conteudo_cifrado).not.toContain(base64)
    expect(r.linha.tamanho).toBe(14)
    expect(r.lido.base64).toBe(base64)
    expect(r.lido.sha256).toBe(r.linha.sha256)
  })

  it('pelo app o escritório só grava o original; outra conta não lê', async () => {
    const r = await como({ uid: f.donoA }, async (tx) => ({
      original: await erroDe(
        tx,
        (sp) =>
          sp`select arquivo_assinatura_gravar(${f.contaA}, ${envelopeA}, 'original', 'application/pdf', ${base64}, ${CHAVE})`,
      ),
      selfie: await erroDe(
        tx,
        (sp) =>
          sp`select arquivo_assinatura_gravar(${f.contaA}, ${envelopeA}, 'selfie', 'image/jpeg', ${base64}, ${CHAVE})`,
      ),
      outraConta: await erroDe(
        tx,
        (sp) =>
          sp`select arquivo_assinatura_gravar(${f.contaB}, null, 'original', 'application/pdf', ${base64}, ${CHAVE})`,
      ),
    }))
    expect(r.original).toBeNull()
    expect(r.selfie?.code).toBe(SEM_PERMISSAO)
    expect(r.outraConta?.code).toBe(SEM_PERMISSAO)

    // Grava como servidor e tenta ler como dono de B na mesma transação de teste.
    const erroB = await como('service_role', async (tx) => {
      const [g] = await tx<{ id: string }[]>`
        select arquivo_assinatura_gravar(${f.contaA}, ${envelopeA}, 'original', 'application/pdf', ${base64}, ${CHAVE}) as id
      `
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: f.donoB, role: 'authenticated' })}, true)`
      await tx.unsafe('set local role authenticated')
      return erroDe(tx, (sp) => sp`select * from arquivo_assinatura_ler(${g!.id}, ${CHAVE})`)
    })
    expect(erroB?.message).toContain('não encontrado')
  })

  it('arquivo não aceita alteração', async () => {
    const erro = await como('service_role', async (tx) => {
      const [g] = await tx<{ id: string }[]>`
        select arquivo_assinatura_gravar(${f.contaA}, ${envelopeA}, 'assinado', 'application/pdf', ${base64}, ${CHAVE}) as id
      `
      return erroDe(tx, (sp) => sp`update arquivo_assinatura set tipo = 'x' where id = ${g!.id}`)
    })
    expect(erro).not.toBeNull()
  })
})

describe('modelos de documento', () => {
  const modelo = () => ({
    conta_id: f.contaA,
    tipo: 'contrato',
    nome: 'Contrato',
    conteudo: 'Texto {nome}',
  })

  it('admin cria; membro não', async () => {
    const r = {
      admin: await como({ uid: f.adminA }, (tx) =>
        erroDe(tx, (sp) => sp`insert into modelo_documento ${sp(modelo())}`),
      ),
      membro: await como({ uid: f.membroA }, (tx) =>
        erroDe(tx, (sp) => sp`insert into modelo_documento ${sp(modelo())}`),
      ),
    }
    expect(r.admin).toBeNull()
    expect(r.membro?.code).toBe(SEM_PERMISSAO)
  })
})

describe('CPF do contato', () => {
  it('lê o CPF cifrado da própria conta; outra conta recebe nulo', async () => {
    const [c] = await sql<{ contato_id: string }[]>`
      select contato_id from envelope where id = ${envelopeA}
    `
    const contato = c!.contato_id
    await sql`
      insert into dado_sensivel (conta_id, contato_id, tipo, valor_cifrado)
      values (${f.contaA}, ${contato}, 'cpf', extensions.armor(extensions.pgp_sym_encrypt('12345678901', ${CHAVE})))
    `
    const meu = await como({ uid: f.membroA }, async (tx) => {
      const [r] = await tx<
        { cpf: string | null }[]
      >`select assinatura_cpf_contato(${contato}, ${CHAVE}) as cpf`
      return r!.cpf
    })
    const deB = await como({ uid: f.donoB }, async (tx) => {
      const [r] = await tx<
        { cpf: string | null }[]
      >`select assinatura_cpf_contato(${contato}, ${CHAVE}) as cpf`
      return r!.cpf
    })
    expect(meu).toBe('12345678901')
    expect(deB).toBeNull()
  })
})
