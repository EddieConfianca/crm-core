import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  comoUsuario,
  conectar,
  criarFixture,
  erroDe,
  eTabelaUnica,
  inserir,
  linhaUnica,
  novaLinha,
  removerFixture,
  SEM_PERMISSAO,
  type Fixture,
} from './helpers'

const sql = conectar()
let f: Fixture

beforeAll(async () => {
  f = await criarFixture(sql)
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

type Papel = 'dono' | 'admin' | 'membro'
const uid = (p: Papel) => (p === 'dono' ? f.donoA : p === 'admin' ? f.adminA : f.membroA)

async function vê(papel: Papel, tabela: string, id: string) {
  const linhas = await comoUsuario(
    sql,
    uid(papel),
    (tx) => tx`select id from ${tx(tabela)} where id = ${id}`,
  )
  return linhas.length === 1
}

async function insere(papel: Papel, tabela: string, linha: Record<string, unknown>) {
  const erro = await comoUsuario(sql, uid(papel), (tx) =>
    erroDe(tx, (sp) => sp`insert into ${sp(tabela)} ${sp(linha)}`),
  )
  if (erro && erro.code !== SEM_PERMISSAO) throw erro
  return erro === null
}

async function atualiza(papel: Papel, tabela: string, id: string) {
  const linhas = await comoUsuario(
    sql,
    uid(papel),
    (tx) => tx`update ${tx(tabela)} set id = id where id = ${id} returning id`,
  )
  return linhas.length === 1
}

async function apaga(papel: Papel, tabela: string, id: string) {
  const linhas = await comoUsuario(
    sql,
    uid(papel),
    (tx) => tx`delete from ${tx(tabela)} where id = ${id} returning id`,
  )
  return linhas.length === 1
}

// Matriz de permissões por papel, dentro da própria conta (docs/core/policies-rls.md, seção 6).
// [select, insert, update, delete] para dono, admin e membro.
type Permissoes = [boolean, boolean, boolean, boolean]
const MATRIZ: Record<string, Record<Papel, Permissoes>> = {
  // Template: todos fazem tudo.
  contato: {
    dono: [true, true, true, true],
    admin: [true, true, true, true],
    membro: [true, true, true, true],
  },
  // Só admin.
  automacao: {
    dono: [true, true, true, true],
    admin: [true, true, true, true],
    membro: [false, false, false, false],
  },
  // Só leitura para admin; escrita via worker (service_role).
  execucao_automacao: {
    dono: [true, false, false, false],
    admin: [true, false, false, false],
    membro: [false, false, false, false],
  },
  importacao: {
    dono: [true, true, false, false],
    admin: [true, true, false, false],
    membro: [false, false, false, false],
  },
  exportacao: {
    dono: [true, true, false, false],
    admin: [true, true, false, false],
    membro: [false, false, false, false],
  },
  // Auditoria: só dono lê; todos inserem; ninguém altera nem apaga.
  registro_auditoria: {
    dono: [true, true, false, false],
    admin: [false, true, false, false],
    membro: [false, true, false, false],
  },
  // Todos leem, só admin escreve.
  configuracao_label: {
    dono: [true, true, true, true],
    admin: [true, true, true, true],
    membro: [true, false, false, false],
  },
  // Todos leem, só admin atualiza; insert só no signup; ninguém apaga.
  configuracao_captura: {
    dono: [true, false, true, false],
    admin: [true, false, true, false],
    membro: [true, false, false, false],
  },
  // Convite: só admin; sem update (aceite via Edge Function).
  convite: {
    dono: [true, true, false, true],
    admin: [true, true, false, true],
    membro: [false, false, false, false],
  },
  // Chave de API: só admin; sem delete (revogação por revogada_em).
  chave_api: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [false, false, false, false],
  },
  // Módulos. Somente inserção (evento_assinatura, evidencia_final, documento_assinavel)
  // e envelope_documento ficam em modulos.spec.ts.
  // Atendimento: todos leem, inserem e atualizam; ninguém apaga.
  conversa: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [true, true, true, false],
  },
  mensagem: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [true, true, true, false],
  },
  triagem: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [true, true, true, false],
  },
  envelope: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [true, true, true, false],
  },
  // Consentimento LGPD é prova: insere e lê; sem update nem delete.
  consentimento: {
    dono: [true, true, false, false],
    admin: [true, true, false, false],
    membro: [true, true, false, false],
  },
  // Dado sensível: só admin lê; escrita só service_role.
  dado_sensivel: {
    dono: [true, false, false, false],
    admin: [true, false, false, false],
    membro: [false, false, false, false],
  },
  // Plataforma: a conta só lê; quem escreve é a plataforma (service_role).
  conta_modulo: {
    dono: [true, false, false, false],
    admin: [true, false, false, false],
    membro: [true, false, false, false],
  },
  uso_diario: {
    dono: [true, false, false, false],
    admin: [true, false, false, false],
    membro: [true, false, false, false],
  },
  // Todos leem, só admin atualiza.
  canal_whatsapp: {
    dono: [true, false, true, false],
    admin: [true, false, true, false],
    membro: [true, false, false, false],
  },
  // Só admin lê e atualiza.
  config_ia: {
    dono: [true, false, true, false],
    admin: [true, false, true, false],
    membro: [false, false, false, false],
  },
  // Todos leem; só admin cria e edita rascunho; ninguém apaga.
  roteiro_versao: {
    dono: [true, true, true, false],
    admin: [true, true, true, false],
    membro: [true, false, false, false],
  },
}

async function linhaExistente(tabela: string): Promise<string> {
  if (eTabelaUnica(tabela)) return linhaUnica(sql, f, tabela, 'A')
  return inserir(sql, tabela, await novaLinha(sql, f, tabela, 'A'))
}

describe.each(Object.keys(MATRIZ))('papéis em %s', (tabela) => {
  describe.each(['dono', 'admin', 'membro'] as const)('%s', (papel) => {
    const [podeVer, podeInserir, podeAtualizar, podeApagar] = MATRIZ[tabela]![papel]

    it(`${podeVer ? 'vê' : 'não vê'}`, async () => {
      expect(await vê(papel, tabela, await linhaExistente(tabela))).toBe(podeVer)
    })

    it(`${podeInserir ? 'insere' : 'não insere'}`, async () => {
      const linha = await novaLinha(sql, f, tabela, 'A')
      if (tabela === 'importacao' || tabela === 'exportacao') linha.usuario_id = uid(papel)
      // Tabelas de linha única (configuracao_captura, config_ia, conta_modulo):
      // a RLS barra a segunda antes do índice único.
      expect(await insere(papel, tabela, linha)).toBe(podeInserir)
    })

    it(`${podeAtualizar ? 'atualiza' : 'não atualiza'}`, async () => {
      expect(await atualiza(papel, tabela, await linhaExistente(tabela))).toBe(podeAtualizar)
    })

    it(`${podeApagar ? 'apaga' : 'não apaga'}`, async () => {
      expect(await apaga(papel, tabela, await linhaExistente(tabela))).toBe(podeApagar)
    })
  })
})

describe('integracao_google_agenda: cada um a sua, admin vê todas', () => {
  let integracaoMembro: string

  beforeAll(async () => {
    integracaoMembro = await inserir(sql, 'integracao_google_agenda', {
      conta_id: f.contaA,
      usuario_id: f.membroA,
      refresh_token_criptografado: 'cifrado',
    })
  })

  it('membro vê a própria', async () => {
    expect(await vê('membro', 'integracao_google_agenda', integracaoMembro)).toBe(true)
  })

  it('admin e dono veem a do membro', async () => {
    expect(await vê('admin', 'integracao_google_agenda', integracaoMembro)).toBe(true)
    expect(await vê('dono', 'integracao_google_agenda', integracaoMembro)).toBe(true)
  })

  it('outro membro da conta não vê a do membro', async () => {
    const outra = await inserir(sql, 'integracao_google_agenda', {
      conta_id: f.contaA,
      usuario_id: f.adminA,
      refresh_token_criptografado: 'cifrado',
    })
    expect(await vê('membro', 'integracao_google_agenda', outra)).toBe(false)
  })

  it('admin não altera nem apaga a do membro', async () => {
    expect(await atualiza('admin', 'integracao_google_agenda', integracaoMembro)).toBe(false)
    expect(await apaga('admin', 'integracao_google_agenda', integracaoMembro)).toBe(false)
  })

  it('membro altera e apaga a própria', async () => {
    expect(await atualiza('membro', 'integracao_google_agenda', integracaoMembro)).toBe(true)
    expect(await apaga('membro', 'integracao_google_agenda', integracaoMembro)).toBe(true)
  })

  it('ninguém cria integração em nome de outro usuário', async () => {
    // Uma por usuário (16/12): tira a do membro para ele poder criar de novo.
    await sql`delete from integracao_google_agenda where id = ${integracaoMembro}`
    const linha = { conta_id: f.contaA, usuario_id: f.membroA, refresh_token_criptografado: 'x' }
    expect(await insere('dono', 'integracao_google_agenda', linha)).toBe(false)
    expect(await insere('membro', 'integracao_google_agenda', linha)).toBe(true)
  })
})

describe('conta: só dono altera e apaga', () => {
  it.each(['admin', 'membro'] as const)('%s não altera nem apaga a conta', async (papel) => {
    expect(await atualiza(papel, 'conta', f.contaA)).toBe(false)
    expect(await apaga(papel, 'conta', f.contaA)).toBe(false)
  })

  it('dono altera a conta', async () => {
    expect(await atualiza('dono', 'conta', f.contaA)).toBe(true)
  })

  it('dono apaga a conta', async () => {
    expect(await apaga('dono', 'conta', f.contaA)).toBe(true)
  })
})

describe('usuario: papéis e proteção de campos', () => {
  async function atualizaUsuario(papel: Papel, alvo: string, campos: Record<string, unknown>) {
    return comoUsuario(sql, uid(papel), (tx) =>
      erroDe(tx, async (sp) => {
        const linhas = await sp`update usuario set ${sp(campos)} where id = ${alvo} returning id`
        if (linhas.length === 0) throw new Error('nenhuma linha atualizada')
      }),
    )
  }

  it('membro atualiza o próprio nome', async () => {
    expect(await atualizaUsuario('membro', f.membroA, { nome: 'Novo nome' })).toBeNull()
  })

  it('membro não altera o nome de outro usuário', async () => {
    await expect(atualizaUsuario('membro', f.adminA, { nome: 'x' })).rejects.toThrow(
      'nenhuma linha',
    )
  })

  it.each([
    ['papel', { papel: 'dono' }],
    ['papel', { papel: 'admin' }],
    ['ativo', { ativo: false }],
    ['email', { email: 'outro@teste.local' }],
  ])('membro não muda o próprio %s', async (_campo, campos) => {
    expect((await atualizaUsuario('membro', f.membroA, campos))?.code).toBe(SEM_PERMISSAO)
  })

  it('membro não muda a própria conta_id', async () => {
    expect((await atualizaUsuario('membro', f.membroA, { conta_id: f.contaB }))?.code).toBe(
      SEM_PERMISSAO,
    )
  })

  it('admin não se promove a dono', async () => {
    expect((await atualizaUsuario('admin', f.adminA, { papel: 'dono' }))?.code).toBe(SEM_PERMISSAO)
  })

  it('admin não promove membro a dono', async () => {
    expect((await atualizaUsuario('admin', f.membroA, { papel: 'dono' }))?.code).toBe(SEM_PERMISSAO)
  })

  it('admin não rebaixa nem desativa o dono', async () => {
    expect((await atualizaUsuario('admin', f.donoA, { papel: 'membro' }))?.code).toBe(SEM_PERMISSAO)
    expect((await atualizaUsuario('admin', f.donoA, { ativo: false }))?.code).toBe(SEM_PERMISSAO)
  })

  it('admin não remove o dono', async () => {
    const erro = await comoUsuario(sql, f.adminA, (tx) =>
      erroDe(tx, (sp) => sp`delete from usuario where id = ${f.donoA}`),
    )
    expect(erro?.code).toBe(SEM_PERMISSAO)
  })

  it('admin promove membro a admin e desativa membro', async () => {
    expect(await atualizaUsuario('admin', f.membroA, { papel: 'admin' })).toBeNull()
    expect(await atualizaUsuario('admin', f.membroA, { ativo: false })).toBeNull()
  })

  it('admin remove membro', async () => {
    expect(await apaga('admin', 'usuario', f.membroA)).toBe(true)
  })

  it('dono concede e retira o papel dono', async () => {
    expect(await atualizaUsuario('dono', f.adminA, { papel: 'dono' })).toBeNull()
    expect(await atualizaUsuario('dono', f.membroA, { papel: 'dono' })).toBeNull()
  })

  it('ninguém se auto-remove', async () => {
    for (const papel of ['dono', 'admin', 'membro'] as const) {
      expect(await apaga(papel, 'usuario', uid(papel)), papel).toBe(false)
    }
  })

  it('membro não remove ninguém', async () => {
    expect(await apaga('membro', 'usuario', f.adminA)).toBe(false)
  })
})
