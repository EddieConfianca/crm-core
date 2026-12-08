import { afterAll, describe, expect, it } from 'vitest'
import { conectar } from './helpers'

const sql = conectar()

afterAll(async () => {
  await sql.end()
})

// Regra 1 do CLAUDE.md: toda tabela de public tem RLS. Sem exceção.
describe('cobertura de RLS', () => {
  it('nenhuma tabela em public está sem RLS', async () => {
    const semRls = await sql<{ tabela: string }[]>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not c.relrowsecurity
      order by 1
    `
    expect(semRls.map((l) => l.tabela)).toEqual([])
  })

  it('toda tabela em public tem ao menos uma policy', async () => {
    const semPolicy = await sql<{ tabela: string }[]>`
      select c.relname as tabela
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not exists (
          select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
        )
      order by 1
    `
    expect(semPolicy.map((l) => l.tabela)).toEqual([])
  })

  // View roda como o dono (postgres) por padrão e ignoraria a RLS: exigir security_invoker.
  it('toda view em public é security_invoker', async () => {
    const semInvoker = await sql<{ view: string }[]>`
      select c.relname as view
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any(c.reloptions), false)
      order by 1
    `
    expect(semInvoker.map((l) => l.view)).toEqual([])
  })

  it('toda tabela com atualizado_em tem trigger de updated_at', async () => {
    const semTrigger = await sql<{ tabela: string }[]>`
      select c.table_name as tabela
      from information_schema.columns c
      join information_schema.tables tb
        on tb.table_schema = c.table_schema and tb.table_name = c.table_name
      where c.table_schema = 'public'
        and tb.table_type = 'BASE TABLE'
        and c.column_name = 'atualizado_em'
        and not exists (
          select 1 from information_schema.triggers t
          where t.event_object_schema = 'public'
            and t.event_object_table = c.table_name
            and t.action_statement = 'EXECUTE FUNCTION set_updated_at()'
        )
      order by 1
    `
    expect(semTrigger.map((l) => l.tabela)).toEqual([])
  })

  it('funções de RLS são security definer com search_path fixo', async () => {
    const funcoes = await sql<{ nome: string; definer: boolean; config: string[] | null }[]>`
      select p.proname as nome, p.prosecdef as definer, p.proconfig as config
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in (
          'auth_conta_id', 'auth_papel', 'auth_e_admin', 'auth_e_dono', 'on_auth_user_created',
          'buscar_contato_por_numero'
        )
      order by 1
    `
    expect(funcoes.map((f) => f.nome)).toEqual([
      'auth_conta_id',
      'auth_e_admin',
      'auth_e_dono',
      'auth_papel',
      'buscar_contato_por_numero',
      'on_auth_user_created',
    ])
    for (const f of funcoes) {
      expect(f.definer, f.nome).toBe(true)
      expect(f.config, f.nome).toContain('search_path=public')
    }
  })
})
