-- Triggers do core (docs/core/policies-rls.md, seção 3) e proteção de campos de usuario.

-- updated_at: um trigger por tabela de public que tenha a coluna atualizado_em.
-- A lista vem do catálogo para nenhuma tabela ficar de fora.
do $$
declare
  t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb
      on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'atualizado_em'
      and tb.table_type = 'BASE TABLE'
    order by c.table_name
  loop
    execute format(
      'create trigger %I before update on %I for each row execute function set_updated_at()',
      'trg_' || t || '_updated_at',
      t
    );
  end loop;
end;
$$;

-- Proteção de campos de usuario.
-- As policies de UPDATE se somam: a de perfil próprio deixaria um membro mudar o próprio papel.
-- Regras (valem só para requisições de usuário: roles anon/authenticated):
--   * não-admin não muda papel, ativo, conta_id nem email;
--   * só dono concede ou retira o papel dono, e só dono desativa ou remove um dono.
create or replace function proteger_campos_usuario()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.papel = 'dono' and not auth_e_dono() then
      raise exception 'Só o dono pode remover outro dono'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if not auth_e_admin() and (
    new.papel is distinct from old.papel
    or new.ativo is distinct from old.ativo
    or new.conta_id is distinct from old.conta_id
    or new.email is distinct from old.email
  ) then
    raise exception 'Sem permissão para alterar papel, ativo, conta ou email'
      using errcode = '42501';
  end if;

  if new.papel is distinct from old.papel
    and (old.papel = 'dono' or new.papel = 'dono')
    and not auth_e_dono() then
    raise exception 'Só o dono pode conceder ou retirar o papel dono'
      using errcode = '42501';
  end if;

  if old.papel = 'dono'
    and new.ativo is distinct from old.ativo
    and not auth_e_dono() then
    raise exception 'Só o dono pode desativar outro dono'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger trg_usuario_proteger_campos
  before update or delete on usuario
  for each row execute function proteger_campos_usuario();
