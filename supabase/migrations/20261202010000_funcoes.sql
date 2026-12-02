-- Funções base de RLS e de atualização automática (docs/core/policies-rls.md, seções 1 a 3).
-- Aplicada depois da migration do Drizzle (schema).

-- Conta do usuário logado. Sem usuário ativo, retorna null e a RLS bloqueia tudo.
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

create or replace function set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;
