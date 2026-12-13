# CRM Core - Policies RLS + Função auth_conta_id()

# Policies RLS + Função `auth_conta_id()`

> **Estado em 13/12/2026.** Tudo daqui foi implementado (funções `auth_*`, triggers de
> `updated_at` e signup, policies padrão e especiais, RLS forçada), mais: policies dos módulos
> (`20261202023000_modulos_policies.sql`), `exigir_mesma_conta`/`verificar_mesma_conta`,
> `proteger_campos_usuario`, `bloquear_alteracao` (tabelas de evidência só com inserção),
> `bloquear_roteiro_publicado`, `auditar`/`auditar_conta` (a logo entra na auditoria só como md5 e
> tamanho), funções do bot `bot_atendimento_*` e de integração `integracao_atendimento_*`
> (chamadas com `service_role`; a conta vem sempre do canal ou da chave de API). Os testes rodam
> em `pnpm db:test` e no CI (job "Testes do banco e da API").


1. Função `auth_conta_id()`
2. Funções auxiliares de papel (`auth_papel()`, `auth_e_admin()`)
3. Trigger de `updated_at`
4. Trigger de criação de conta no signup
5. Policies RLS por tabela
6. Policies especiais (conta, usuario, convite)
7. Testes de RLS

---

## 1. Função `auth_conta_id()`

Retorna o `conta_id` do usuário logado. Se não existir, retorna `null` (e RLS bloqueia tudo).

```sql
-- packages/db/functions/auth_conta_id.sql

create or replace function auth_conta_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select conta_id
  from usuario
  where id = auth.uid()
    and ativo = true
$$;
```

**Por que `security definer`:** garante que a função rode com permissões do dono, não do usuário. Evita problemas de RLS recursivo ao consultar `usuario` de dentro de uma policy.

**Por que `stable`:** permite cache dentro da mesma query. Melhora performance.

**Por que `set search_path = public`:** segurança contra search path hijacking.

---

## 2. Funções auxiliares de papel

```sql
-- packages/db/functions/auth_papel.sql

create or replace function auth_papel()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select papel::text
  from usuario
  where id = auth.uid()
    and ativo = true
$$;

create or replace function auth_e_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from usuario
    where id = auth.uid()
      and ativo = true
      and papel in ('dono', 'admin')
  )
$$;

create or replace function auth_e_dono()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from usuario
    where id = auth.uid()
      and ativo = true
      and papel = 'dono'
  )
$$;
```

---

## 3. Trigger de `updated_at`

Toda tabela com `atualizado_em` ganha atualização automática.

```sql
-- packages/db/functions/set_updated_at.sql

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;
```

Aplicar em cada tabela:

```sql
create trigger trg_conta_updated_at
  before update on conta
  for each row execute function set_updated_at();

create trigger trg_usuario_updated_at
  before update on usuario
  for each row execute function set_updated_at();

-- repetir para: empresa, contato, telefone_contato, servico, pipeline,
-- etapa, negocio, atividade, nota, campo_personalizado,
-- valor_campo_personalizado, automacao, configuracao_label,
-- configuracao_captura, integracao_google_agenda
```

---

## 4. Trigger de criação de conta no signup

Quando o Supabase cria um usuário em `auth.users`, criamos `conta` + `usuario` + `pipeline` padrão + `configuracao_captura`.

```sql
-- packages/db/functions/on_auth_user_created.sql

create or replace function on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conta_id uuid;
  v_slug text;
  v_pipeline_id uuid;
  v_etapa_id uuid;
  v_nome_conta text;
  v_contador int := 0;
begin
  -- Nome da conta vem do metadata do signup; fallback para email
  v_nome_conta := coalesce(
    new.raw_user_meta_data->>'nome_empresa',
    split_part(new.email, '@', 1)
  );

  -- Slug único a partir do nome
  v_slug := lower(regexp_replace(v_nome_conta, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);

  while exists (select 1 from conta where slug = v_slug) loop
    v_contador := v_contador + 1;
    v_slug := v_slug || '-' || v_contador;
  end loop;

  -- Cria conta
  insert into conta (nome, slug, plano)
  values (v_nome_conta, v_slug, 'free')
  returning id into v_conta_id;

  -- Cria usuario como dono
  insert into usuario (id, conta_id, nome, email, papel)
  values (
    new.id,
    v_conta_id,
    coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)),
    new.email,
    'dono'
  );

  -- Cria pipeline padrão
  insert into pipeline (conta_id, nome, padrao, ordem)
  values (v_conta_id, 'Funil de Vendas', true, 0)
  returning id into v_pipeline_id;

  -- Cria 6 etapas padrão
  insert into etapa (pipeline_id, nome, ordem, tipo) values
    (v_pipeline_id, 'Novo', 0, 'aberta'),
    (v_pipeline_id, 'Contato feito', 1, 'aberta'),
    (v_pipeline_id, 'Proposta', 2, 'aberta'),
    (v_pipeline_id, 'Negociação', 3, 'aberta'),
    (v_pipeline_id, 'Ganho', 4, 'ganha'),
    (v_pipeline_id, 'Perdido', 5, 'perdida');

  -- Pega a primeira etapa para a config de captura
  select id into v_etapa_id
  from etapa
  where pipeline_id = v_pipeline_id
  order by ordem
  limit 1;

  -- Cria configuração de captura
  insert into configuracao_captura (conta_id, pipeline_id, etapa_id, ativo)
  values (v_conta_id, v_pipeline_id, v_etapa_id, true);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function on_auth_user_created();
```

---

## 5. Policies RLS — padrão

Toda tabela com `conta_id` recebe as mesmas 4 policies.

### Template

```sql
alter table <tabela> enable row level security;

create policy "select_<tabela>" on <tabela>
  for select using (conta_id = auth_conta_id());

create policy "insert_<tabela>" on <tabela>
  for insert with check (conta_id = auth_conta_id());

create policy "update_<tabela>" on <tabela>
  for update using (conta_id = auth_conta_id())
  with check (conta_id = auth_conta_id());

create policy "delete_<tabela>" on <tabela>
  for delete using (conta_id = auth_conta_id());
```

### Tabelas que seguem o template

Aplicar exatamente como está em:

- `empresa`
- `contato`
- `telefone_contato`
- `servico`
- `pipeline`
- `etapa`
- `negocio`
- `atividade`
- `nota`
- `anexo`
- `campo_personalizado`
- `valor_campo_personalizado`
- `evento`
- `configuracao_label`
- `configuracao_captura`
- `integracao_google_agenda`

**Exceções:**

- `etapa` não tem `conta_id` (herda via `pipeline`). Precisa de policy diferente.
- `configuracao_label` e `configuracao_captura`: insert/update só para admin (ver seção 6).

---

## 6. Policies especiais

### `conta`

Usuário só vê a própria conta. Só dono atualiza. Só dono apaga.

```sql
alter table conta enable row level security;

create policy "select_conta" on conta
  for select using (id = auth_conta_id());

create policy "update_conta" on conta
  for update using (id = auth_conta_id() and auth_e_dono())
  with check (id = auth_conta_id());

create policy "delete_conta" on conta
  for delete using (id = auth_conta_id() and auth_e_dono());

-- Insert é feito via trigger com security definer, então não precisa de policy
```

### `usuario`

Usuário vê todos os usuários da sua conta. Só admin convida, altera papel ou remove.

```sql
alter table usuario enable row level security;

create policy "select_usuario" on usuario
  for select using (conta_id = auth_conta_id());

create policy "update_usuario" on usuario
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_usuario" on usuario
  for delete using (
    conta_id = auth_conta_id()
    and auth_e_admin()
    and id <> auth.uid()  -- não pode se auto-remover
  );

-- Insert via trigger com security definer
```

**Exceção para o próprio usuário:** permitir que qualquer usuário atualize o próprio nome.

```sql
create policy "usuario_atualiza_proprio_perfil" on usuario
  for update using (id = auth.uid())
  with check (id = auth.uid() and conta_id = auth_conta_id());
```

### `convite`

Admin cria. Aceitação é via Edge Function com `service_role`.

```sql
alter table convite enable row level security;

create policy "select_convite" on convite
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_convite" on convite
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "delete_convite" on convite
  for delete using (conta_id = auth_conta_id() and auth_e_admin());

-- Aceitação é feita via Edge Function com service_role, ignora RLS
```

### `etapa`

Sem `conta_id`. Precisa de join com `pipeline`.

```sql
alter table etapa enable row level security;

create policy "select_etapa" on etapa
  for select using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "insert_etapa" on etapa
  for insert with check (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "update_etapa" on etapa
  for update using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  )
  with check (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "delete_etapa" on etapa
  for delete using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );
```

### `automacao`, `execucao_automacao`

Só admin acessa. Membro não vê.

```sql
alter table automacao enable row level security;

create policy "select_automacao" on automacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_automacao" on automacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_automacao" on automacao
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_automacao" on automacao
  for delete using (conta_id = auth_conta_id() and auth_e_admin());

-- execucao_automacao: mesma regra
alter table execucao_automacao enable row level security;

create policy "select_execucao" on execucao_automacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

-- Insert/update via worker com service_role
```

### `importacao`, `exportacao`

Só admin.

```sql
alter table importacao enable row level security;

create policy "select_importacao" on importacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_importacao" on importacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

-- Update via worker com service_role

alter table exportacao enable row level security;

create policy "select_exportacao" on exportacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_exportacao" on exportacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

-- Update via worker com service_role
```

### `registro_auditoria`

Só dono lê. Sem update nem delete (auditoria é imutável).

```sql
alter table registro_auditoria enable row level security;

create policy "select_auditoria" on registro_auditoria
  for select using (conta_id = auth_conta_id() and auth_e_dono());

-- Insert é feito pela aplicação, permitindo qualquer usuário da conta
create policy "insert_auditoria" on registro_auditoria
  for insert with check (conta_id = auth_conta_id());

-- Sem update, sem delete. Auditoria não se apaga.
```

### `configuracao_label`

Leitura para todos da conta. Escrita só admin.

```sql
alter table configuracao_label enable row level security;

create policy "select_config_label" on configuracao_label
  for select using (conta_id = auth_conta_id());

create policy "insert_config_label" on configuracao_label
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_config_label" on configuracao_label
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_config_label" on configuracao_label
  for delete using (conta_id = auth_conta_id() and auth_e_admin());
```

### `configuracao_captura`

Leitura para todos. Escrita só admin.

```sql
alter table configuracao_captura enable row level security;

create policy "select_config_captura" on configuracao_captura
  for select using (conta_id = auth_conta_id());

create policy "update_config_captura" on configuracao_captura
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- Insert via trigger no signup (security definer)
```

### `integracao_google_agenda`

Usuário só vê e gerencia a própria integração. Admin vê todas.

```sql
alter table integracao_google_agenda enable row level security;

create policy "select_integracao" on integracao_google_agenda
  for select using (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or auth_e_admin())
  );

create policy "insert_integracao" on integracao_google_agenda
  for insert with check (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  );

create policy "update_integracao" on integracao_google_agenda
  for update using (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  )
  with check (conta_id = auth_conta_id());

create policy "delete_integracao" on integracao_google_agenda
  for delete using (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  );
```

### Link de captura (Edge Function)

O link público `/c/{slug}` **não** usa RLS. Ele roda via Edge Function com `service_role`, que ignora RLS. A função:

1. Valida o slug.
2. Busca `conta_id` e `pipeline_id`/`etapa_id` em `configuracao_captura`.
3. Insere contato + negócio + atividade.
4. Aplica rate limit.

Nenhuma policy precisa ser criada para anônimo. O `service_role` bypassa RLS por design.

---

## 7. Forçar RLS em todas as tabelas

Boa prática: garantir que nenhuma tabela fique sem RLS.

```sql
-- Verificação
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and rowsecurity = false;
```

Se aparecer alguma tabela sem RLS, corrija. **Sem exceção.**

---

## 8. Testes de RLS

Testes obrigatórios no CI. Cada teste tenta vazar dados.

### Estrutura

Dois usuários, duas contas. Usuário A tenta acessar dados da conta B. Deve falhar.

```sql
-- Setup: cria conta A, conta B, usuário A, usuário B
-- (via service_role, fora de RLS)

-- Teste 1: usuário A não vê contatos da conta B
set local role authenticated;
set local request.jwt.claims = '{"sub": "<uuid-usuario-A>"}';

select count(*) from contato where conta_id = '<conta-B>';
-- Esperado: 0

-- Teste 2: usuário A não consegue inserir contato na conta B
insert into contato (conta_id, nome) values ('<conta-B>', 'Teste');
-- Esperado: erro de RLS

-- Teste 3: usuário membro não vê automações
set local request.jwt.claims = '{"sub": "<uuid-membro-A>"}';
select count(*) from automacao;
-- Esperado: 0

-- Teste 4: usuário membro não consegue exportar
insert into exportacao (conta_id, usuario_id, entidade, formato)
values ('<conta-A>', '<uuid-membro-A>', 'contato', 'csv');
-- Esperado: erro de RLS
```

### Onde rodar

- **Local:** `supabase db test` ou `pgTAP`.
- **CI:** GitHub Actions roda os testes antes de aplicar migrations.

### Cobertura mínima

1. Isolamento entre contas (select, insert, update, delete).
2. Restrição por papel (membro não faz o que admin faz).
3. Auditoria: dono lê, outros não.
4. Imutabilidade de auditoria (sem update, sem delete).
5. `etapa` via join com pipeline.
6. Integração Google: usuário só vê a própria.

---

## 9. Ordem de execução no banco

Para aplicar tudo sem erro:

```
1. Extensões (pgcrypto para gen_random_uuid)
2. Enums
3. Tabelas (na ordem de dependência)
4. Índices
5. Funções: auth_conta_id, auth_papel, auth_e_admin, auth_e_dono, set_updated_at
6. Triggers de updated_at
7. Habilitar RLS em todas as tabelas
8. Policies
9. Trigger de signup (on_auth_user_created)
10. Seed de desenvolvimento
```

---

## 10. Estrutura final de arquivos

```
packages/db/
  schema/           (já entregue)
  functions/
    auth_conta_id.sql
    auth_papel.sql
    set_updated_at.sql
    on_auth_user_created.sql
  policies/
    conta.sql
    usuario.sql
    convite.sql
    empresa.sql
    contato.sql
    telefone_contato.sql
    servico.sql
    pipeline.sql
    etapa.sql
    negocio.sql
    atividade.sql
    nota.sql
    anexo.sql
    campo_personalizado.sql
    valor_campo_personalizado.sql
    automacao.sql
    execucao_automacao.sql
    evento.sql
    importacao.sql
    exportacao.sql
    registro_auditoria.sql
    configuracao_label.sql
    configuracao_captura.sql
    integracao_google_agenda.sql
  migrations/       (geradas pelo drizzle-kit)
  tests/
    rls.spec.sql
```

---