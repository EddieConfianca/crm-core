-- Assistente (E21, 27/12): a auditoria grava de onde veio a ação ("via Assistente") e a tarefa
-- pode ser de dia inteiro.

create or replace function auditar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_linha jsonb := coalesce(v_new, v_old);
  v_id uuid := (v_linha->>'id')::uuid;
  v_conta uuid := (v_linha->>'conta_id')::uuid;
  v_usuario uuid;
  v_ts timestamptz := clock_timestamp();
  v_campo text;
  -- Origem da ação (header x-crm-origem que o app repassa ao PostgREST); só 'assistente' vale.
  v_origem text := case
    when coalesce(current_setting('request.headers', true), '') <> ''
      and (current_setting('request.headers', true)::jsonb->>'x-crm-origem') = 'assistente'
    then 'assistente'
  end;
begin
  if v_conta is null and v_linha ? 'pipeline_id' then
    select conta_id into v_conta from pipeline where id = (v_linha->>'pipeline_id')::uuid;
  end if;
  -- Conta (ou pipeline) sendo apagada em cascata: nada a auditar.
  if v_conta is null or not exists (select 1 from conta where id = v_conta) then
    return null;
  end if;

  select id into v_usuario from usuario where id = auth.uid() and conta_id = v_conta;

  if tg_op = 'INSERT' then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_novo, criado_em, origem)
    values (v_conta, v_usuario, tg_table_name, v_id, 'criar', v_new::text, v_ts, v_origem);
  elsif tg_op = 'DELETE' then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_anterior, criado_em, origem)
    values (v_conta, v_usuario, tg_table_name, v_id, 'remover', v_old::text, v_ts, v_origem);
  elsif v_old->'deletado_em' = 'null'::jsonb and v_new->'deletado_em' <> 'null'::jsonb then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_anterior, criado_em, origem)
    values (v_conta, v_usuario, tg_table_name, v_id, 'remover', v_old::text, v_ts, v_origem);
  else
    for v_campo in
      select key from jsonb_each(v_new)
      where key <> 'atualizado_em'
        and v_new->key is distinct from v_old->key
    loop
      insert into registro_auditoria (
        conta_id, usuario_id, entidade, entidade_id, acao, campo, valor_anterior, valor_novo, criado_em, origem
      ) values (
        v_conta, v_usuario, tg_table_name, v_id, 'atualizar', v_campo,
        v_old->>v_campo, v_new->>v_campo, v_ts, v_origem
      );
    end loop;
  end if;
  return null;
end;
$$;

-- Tarefa de dia inteiro vence no fim do dia (23:59) no fuso da conta, para não ficar "atrasada"
-- durante o próprio dia. Vale também para quem grava direto pelo PostgREST.
create or replace function atividade_dia_inteiro()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_fuso text;
begin
  if new.dia_inteiro and new.data_vencimento is not null then
    select fuso_horario into v_fuso from conta where id = new.conta_id;
    v_fuso := coalesce(v_fuso, 'America/Sao_Paulo');
    new.data_vencimento :=
      ((new.data_vencimento at time zone v_fuso)::date + time '23:59') at time zone v_fuso;
  end if;
  return new;
end;
$$;

create trigger trg_atividade_dia_inteiro
  before insert or update of dia_inteiro, data_vencimento on atividade
  for each row execute function atividade_dia_inteiro();
