-- Auditoria da conta (CLAUDE.md, regra 8). A tela de Configurações (E10, passo 7) passa a
-- alterar nome e fuso horário da conta. auditar() procura `conta_id` na linha, que a tabela
-- conta não tem (a chave é o próprio id); por isso uma função própria, só para UPDATE
-- (a conta nasce pelo trigger de signup e é apagada com tudo em cascata).

create or replace function auditar_conta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_usuario uuid;
  v_ts timestamptz := clock_timestamp();
  v_campo text;
begin
  select id into v_usuario from usuario where id = auth.uid() and conta_id = new.id;
  for v_campo in
    select key from jsonb_each(v_new)
    where key <> 'atualizado_em'
      and v_new->key is distinct from v_old->key
  loop
    insert into registro_auditoria (
      conta_id, usuario_id, entidade, entidade_id, acao, campo, valor_anterior, valor_novo, criado_em
    ) values (
      new.id, v_usuario, 'conta', new.id, 'atualizar', v_campo,
      v_old->>v_campo, v_new->>v_campo, v_ts
    );
  end loop;
  return null;
end;
$$;

revoke all on function auditar_conta() from public, anon, authenticated;

create trigger trg_conta_auditoria
  after update on conta
  for each row execute function auditar_conta();
