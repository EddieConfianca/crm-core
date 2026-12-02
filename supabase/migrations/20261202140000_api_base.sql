-- API base (T6): auditoria, eventos de negócio, status x etapa, limite de etapas e
-- isolamento de referências entre contas. Tudo em trigger para valer também para quem
-- grava direto pelo PostgREST e para as rotas de integração (service_role).

-- ---------------------------------------------------------------------------
-- 1. Auditoria genérica.
--    criar: snapshot em valor_novo; atualizar: uma linha por campo alterado;
--    remover: hard delete ou soft delete (deletado_em preenchido), snapshot em valor_anterior.
--    usuario_id = auth.uid() quando é um usuário da conta (service_role grava null;
--    a integração do bot define o usuário de sistema nas claims).
-- ---------------------------------------------------------------------------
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
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_novo, criado_em)
    values (v_conta, v_usuario, tg_table_name, v_id, 'criar', v_new::text, v_ts);
  elsif tg_op = 'DELETE' then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_anterior, criado_em)
    values (v_conta, v_usuario, tg_table_name, v_id, 'remover', v_old::text, v_ts);
  elsif v_old->'deletado_em' = 'null'::jsonb and v_new->'deletado_em' <> 'null'::jsonb then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_anterior, criado_em)
    values (v_conta, v_usuario, tg_table_name, v_id, 'remover', v_old::text, v_ts);
  else
    for v_campo in
      select key from jsonb_each(v_new)
      where key <> 'atualizado_em'
        and v_new->key is distinct from v_old->key
    loop
      insert into registro_auditoria (
        conta_id, usuario_id, entidade, entidade_id, acao, campo, valor_anterior, valor_novo, criado_em
      ) values (
        v_conta, v_usuario, tg_table_name, v_id, 'atualizar', v_campo,
        v_old->>v_campo, v_new->>v_campo, v_ts
      );
    end loop;
  end if;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'empresa', 'contato', 'telefone_contato', 'servico', 'pipeline', 'etapa',
    'negocio', 'atividade', 'nota'
  ]
  loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function auditar()',
      'trg_' || t || '_auditoria', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Referências só dentro da mesma conta. FKs ignoram RLS: sem isto, um usuário
--    poderia ligar seu negócio a contato, etapa ou usuário de outra conta.
-- ---------------------------------------------------------------------------
create or replace function exigir_mesma_conta(p_tabela text, p_id uuid, p_conta uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_conta uuid;
begin
  if p_id is null then
    return;
  end if;
  execute format('select conta_id from %I where id = $1', p_tabela) into v_conta using p_id;
  if v_conta is distinct from p_conta then
    raise exception 'Referência inválida: % não pertence à conta', p_tabela
      using errcode = 'CRM02', detail = p_tabela;
  end if;
end;
$$;

revoke all on function exigir_mesma_conta(text, uuid, uuid) from public, anon;
grant execute on function exigir_mesma_conta(text, uuid, uuid) to authenticated, service_role;

create or replace function verificar_mesma_conta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'negocio' then
    perform exigir_mesma_conta('contato', new.contato_id, new.conta_id);
    perform exigir_mesma_conta('empresa', new.empresa_id, new.conta_id);
    perform exigir_mesma_conta('servico', new.servico_id, new.conta_id);
    perform exigir_mesma_conta('pipeline', new.pipeline_id, new.conta_id);
    perform exigir_mesma_conta('usuario', new.responsavel_id, new.conta_id);
    if not exists (
      select 1 from etapa where id = new.etapa_id and pipeline_id = new.pipeline_id
    ) then
      raise exception 'Referência inválida: etapa não pertence ao pipeline'
        using errcode = 'CRM02', detail = 'etapa';
    end if;
  elsif tg_table_name = 'contato' then
    perform exigir_mesma_conta('empresa', new.empresa_id, new.conta_id);
    perform exigir_mesma_conta('usuario', new.responsavel_id, new.conta_id);
  elsif tg_table_name = 'telefone_contato' then
    perform exigir_mesma_conta('contato', new.contato_id, new.conta_id);
  elsif tg_table_name in ('atividade', 'nota') then
    perform exigir_mesma_conta('contato', new.contato_id, new.conta_id);
    perform exigir_mesma_conta('negocio', new.negocio_id, new.conta_id);
  end if;
  return new;
end;
$$;

-- Prefixo "a_": before triggers rodam em ordem alfabética; a checagem vem primeiro.
do $$
declare
  t text;
begin
  foreach t in array array['negocio', 'contato', 'telefone_contato', 'atividade', 'nota']
  loop
    execute format(
      'create trigger %I before insert or update on %I for each row execute function verificar_mesma_conta()',
      'trg_' || t || '_a_mesma_conta', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Status do negócio acompanha o tipo da etapa.
--    Etapa ganha => ganho; perdida => perdido; aberta => aberto.
--    Sem troca de etapa, o status pode ser definido direto (ganhar/perder sem etapa do tipo).
--    motivo_perda só existe enquanto o negócio está perdido.
-- ---------------------------------------------------------------------------
create or replace function negocio_sincronizar_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tipo tipo_etapa;
begin
  if tg_op = 'INSERT' or new.etapa_id is distinct from old.etapa_id then
    select tipo into v_tipo from etapa where id = new.etapa_id;
    if found then
      new.status := case v_tipo
        when 'ganha' then 'ganho'::status_negocio
        when 'perdida' then 'perdido'::status_negocio
        else 'aberto'::status_negocio
      end;
    end if;
  end if;
  if new.status <> 'perdido' then
    new.motivo_perda := null;
  end if;
  return new;
end;
$$;

create trigger trg_negocio_b_status
  before insert or update on negocio
  for each row execute function negocio_sincronizar_status();

-- ---------------------------------------------------------------------------
-- 4. Eventos de negócio (docs/alinhamento.md: payload com pipelineId, etapaId,
--    etapaAnteriorId, servicoId, status, responsavelId).
-- ---------------------------------------------------------------------------
create or replace function negocio_emitir_evento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payload jsonb;
begin
  if new.deletado_em is not null then
    return null;
  end if;

  v_payload := jsonb_build_object(
    'negocioId', new.id,
    'pipelineId', new.pipeline_id,
    'etapaId', new.etapa_id,
    'etapaAnteriorId', case when tg_op = 'UPDATE' then old.etapa_id end,
    'servicoId', new.servico_id,
    'status', new.status,
    'responsavelId', new.responsavel_id
  );

  if tg_op = 'INSERT' then
    insert into evento (conta_id, tipo, payload, criado_em)
    values (new.conta_id, 'negocio.criado', v_payload, clock_timestamp());
    return null;
  end if;

  if new.etapa_id is distinct from old.etapa_id then
    insert into evento (conta_id, tipo, payload, criado_em)
    values (new.conta_id, 'negocio.etapa_alterada', v_payload, clock_timestamp());
  end if;

  if new.status is distinct from old.status and new.status = 'ganho' then
    insert into evento (conta_id, tipo, payload, criado_em)
    values (new.conta_id, 'negocio.ganho', v_payload, clock_timestamp());
  elsif new.status is distinct from old.status and new.status = 'perdido' then
    insert into evento (conta_id, tipo, payload, criado_em)
    values (
      new.conta_id, 'negocio.perdido',
      v_payload || jsonb_build_object('motivo', new.motivo_perda),
      clock_timestamp()
    );
  end if;
  return null;
end;
$$;

create trigger trg_negocio_evento
  after insert or update on negocio
  for each row execute function negocio_emitir_evento();

-- ---------------------------------------------------------------------------
-- 5. Limite de 9 etapas por pipeline. Trava o pipeline para duas inserções
--    simultâneas não passarem juntas da 9ª.
-- ---------------------------------------------------------------------------
create or replace function etapa_limite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.pipeline_id = old.pipeline_id then
    return new;
  end if;
  perform 1 from pipeline where id = new.pipeline_id for update;
  if (select count(*) from etapa where pipeline_id = new.pipeline_id) >= 9 then
    raise exception 'Você atingiu o limite de 9 etapas.'
      using errcode = 'CRM01';
  end if;
  return new;
end;
$$;

create trigger trg_etapa_limite
  before insert or update of pipeline_id on etapa
  for each row execute function etapa_limite();
