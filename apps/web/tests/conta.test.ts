import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as obter, PATCH as atualizar } from '@/app/api/v1/conta/route'
import { auditoriaDe, cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// GET/PATCH /conta (Configurações, E10 passo 7).
let dono: Usuario
let membro: Usuario
let outra: Usuario

beforeAll(async () => {
  dono = await cadastrar('dona-conta')
  membro = await membroDe(dono, 'membro-conta')
  outra = await cadastrar('outra-conta')
})
afterAll(limpar)

describe('GET /conta', () => {
  it('devolve a própria conta para qualquer papel', async () => {
    const r = await chamar(obter, { token: membro.token })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ id: dono.contaId, plano: expect.any(String) })
    expect(Object.keys(r.body).sort()).toEqual(
      ['corMarca', 'criadoEm', 'fusoHorario', 'id', 'logo', 'nome', 'plano', 'slug'].sort(),
    )
    const o = await chamar(obter, { token: outra.token })
    expect(o.body.id).toBe(outra.contaId)
  })

  it('sem sessão: 401', async () => {
    expect((await chamar(obter)).status).toBe(401)
  })
})

describe('PATCH /conta', () => {
  it('dono altera nome e fuso, com auditoria', async () => {
    const r = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      body: { nome: 'Escritório Novo', fusoHorario: 'America/Manaus' },
    })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ nome: 'Escritório Novo', fusoHorario: 'America/Manaus' })
    const aud = await auditoriaDe(dono.contaId)
    expect(aud.filter((a) => a.entidade === 'conta').map((a) => a.campo)).toEqual(
      expect.arrayContaining(['nome', 'fuso_horario']),
    )
    expect(aud.every((a) => a.usuario_id === dono.id)).toBe(true)
  })

  it('membro: 403 e nada muda', async () => {
    const r = await chamar(atualizar, {
      token: membro.token,
      method: 'PATCH',
      body: { nome: 'Tentativa' },
    })
    expect(r.status).toBe(403)
    const [c] = await sql<{ nome: string }[]>`select nome from conta where id = ${dono.contaId}`
    expect(c!.nome).toBe('Escritório Novo')
  })

  it('fuso inválido, corpo vazio ou campo extra: 400', async () => {
    for (const body of [
      { fusoHorario: 'Lugar/Nenhum' },
      {},
      { slug: 'x' },
      { contaId: outra.contaId },
    ]) {
      const r = await chamar(atualizar, { token: dono.token, method: 'PATCH', body })
      expect(r.status, JSON.stringify(body)).toBe(400)
    }
  })

  it('dono não alcança outra conta', async () => {
    await chamar(atualizar, { token: dono.token, method: 'PATCH', body: { nome: 'Só a minha' } })
    const [c] = await sql<{ nome: string }[]>`select nome from conta where id = ${outra.contaId}`
    expect(c!.nome).not.toBe('Só a minha')
  })
})

describe('logo da conta', () => {
  // PNG 1x1 transparente.
  const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

  it('dono grava e remove a logo; auditoria guarda só o resumo', async () => {
    const r = await chamar(atualizar, { token: dono.token, method: 'PATCH', body: { logo: PNG } })
    expect(r.status).toBe(200)
    expect(r.body.logo).toBe(PNG)
    const lida = await chamar(obter, { token: membro.token })
    expect(lida.body.logo).toBe(PNG)
    const [a] = await sql<{ valor_novo: string }[]>`
      select valor_novo from registro_auditoria
      where entidade_id = ${dono.contaId} and campo = 'logo' order by criado_em desc limit 1`
    expect(a!.valor_novo).toMatch(/^md5:[0-9a-f]{32} \(\d+ caracteres\)$/)

    const sem = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      body: { logo: null },
    })
    expect(sem.status).toBe(200)
    expect(sem.body.logo).toBeNull()
  })

  it('membro não troca a logo', async () => {
    const r = await chamar(atualizar, { token: membro.token, method: 'PATCH', body: { logo: PNG } })
    expect(r.status).toBe(403)
  })

  it('SVG, texto qualquer ou imagem grande demais: 400', async () => {
    for (const logo of [
      'data:image/svg+xml;base64,PHN2Zy8+',
      'https://exemplo.com/logo.png',
      'data:image/png;base64,' + 'A'.repeat(300_001),
    ]) {
      const r = await chamar(atualizar, { token: dono.token, method: 'PATCH', body: { logo } })
      expect(r.status, logo.slice(0, 30)).toBe(400)
    }
  })

  it('o banco também recusa formato inválido', async () => {
    await expect(
      sql`update conta set logo = 'data:image/svg+xml;base64,PHN2Zy8+' where id = ${dono.contaId}`,
    ).rejects.toThrow(/conta_logo_formato/)
  })
})

describe('cor da marca (Kit de Marca)', () => {
  it('dono grava a cor (vira minúscula), todos leem, auditoria registra; null volta ao padrão', async () => {
    const r = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      body: { corMarca: '#2563EB' },
    })
    expect(r.status).toBe(200)
    expect(r.body.corMarca).toBe('#2563eb')
    const lida = await chamar(obter, { token: membro.token })
    expect(lida.body.corMarca).toBe('#2563eb')
    const aud = await auditoriaDe(dono.contaId)
    expect(aud.some((a) => a.campo === 'cor_marca')).toBe(true)

    const padrao = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      body: { corMarca: null },
    })
    expect(padrao.status).toBe(200)
    expect(padrao.body.corMarca).toBeNull()
  })

  it('membro não troca a cor', async () => {
    const r = await chamar(atualizar, {
      token: membro.token,
      method: 'PATCH',
      body: { corMarca: '#047857' },
    })
    expect(r.status).toBe(403)
  })

  it('formato inválido: 400 na API e recusa no banco', async () => {
    for (const corMarca of ['azul', '#12345', '#1234567', 'rgb(0,0,0)', '#gg0000']) {
      const r = await chamar(atualizar, { token: dono.token, method: 'PATCH', body: { corMarca } })
      expect(r.status, corMarca).toBe(400)
    }
    await expect(
      sql`update conta set cor_marca = 'red' where id = ${dono.contaId}`,
    ).rejects.toThrow(/conta_cor_marca_formato/)
  })
})
