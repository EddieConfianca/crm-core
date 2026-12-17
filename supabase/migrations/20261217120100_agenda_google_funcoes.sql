-- Google Agenda da Deyzi (E12, 16/12): a Deyzi oferece horários livres da agenda do advogado e
-- cria a reunião (Google Meet) quando a pessoa escolhe. Aqui: proteção do token, auditoria, a
-- agenda usada pelo bot e as funções do bot (service_role) para marcar a reunião no CRM.

-- ---------------------------------------------------------------------------
-- 1. No máximo uma agenda da Deyzi por conta.
-- ---------------------------------------------------------------------------
create unique index unico_agenda_do_bot on integracao_google_agenda (conta_id)
  where usada_pelo_bot;

-- ---------------------------------------------------------------------------
-- 2. Escolher a agenda da Deyzi e os horários só pelas funções da seção 5 (que conferem o
--    papel). Gravação direta pelo PostgREST (authenticated) não mexe nessas colunas. As
--    policies de 01/12 continuam: cada um conecta, altera e apaga a própria integração.
--    O token é sempre cifrado; a API nunca seleciona essa coluna.
-- ---------------------------------------------------------------------------
create or replace function proteger_integracao_google()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Dentro das funções security definer o usuário corrente é o dono delas, não authenticated.
  if current_user in ('authenticated', 'anon') and (
    (tg_op = 'INSERT' and (new.usada_pelo_bot or new.horarios_bot is not null))
    or (tg_op = 'UPDATE' and (
      new.usada_pelo_bot is distinct from old.usada_pelo_bot
      or new.horarios_bot is distinct from old.horarios_bot
    ))
  ) then
    raise exception 'Use Configurações > Agenda para mudar a agenda da Deyzi.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_integracao_google_agenda_proteger
  before insert or update on integracao_google_agenda
  for each row execute function proteger_integracao_google();

-- ---------------------------------------------------------------------------
-- 3. Auditoria (regra 8) sem o token: troca o valor cifrado por um marcador.
-- ---------------------------------------------------------------------------
create or replace function auditar_integracao_google()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'refresh_token_criptografado' end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'refresh_token_criptografado' end;
  v_linha jsonb := coalesce(v_new, v_old);
  v_conta uuid := (v_linha->>'conta_id')::uuid;
  v_id uuid := (v_linha->>'id')::uuid;
  v_usuario uuid;
  v_ts timestamptz := clock_timestamp();
  v_campo text;
begin
  if not exists (select 1 from conta where id = v_conta) then
    return null;
  end if;
  select id into v_usuario from usuario where id = auth.uid() and conta_id = v_conta;

  if tg_op = 'INSERT' then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_novo, criado_em)
    values (v_conta, v_usuario, tg_table_name, v_id, 'criar', v_new::text, v_ts);
  elsif tg_op = 'DELETE' then
    insert into registro_auditoria (conta_id, usuario_id, entidade, entidade_id, acao, valor_anterior, criado_em)
    values (v_conta, v_usuario, tg_table_name, v_id, 'remover', v_old::text, v_ts);
  else
    if old.refresh_token_criptografado is distinct from new.refresh_token_criptografado then
      insert into registro_auditoria (
        conta_id, usuario_id, entidade, entidade_id, acao, campo, valor_anterior, valor_novo, criado_em
      ) values (
        v_conta, v_usuario, tg_table_name, v_id, 'atualizar', 'refresh_token_criptografado',
        '[cifrado]', '[cifrado, novo]', v_ts
      );
    end if;
    for v_campo in
      select key from jsonb_each(v_new)
      where key <> 'atualizado_em' and v_new->key is distinct from v_old->key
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

revoke all on function auditar_integracao_google() from public, anon, authenticated;

create trigger trg_integracao_google_agenda_auditoria
  after insert or update or delete on integracao_google_agenda
  for each row execute function auditar_integracao_google();

-- ---------------------------------------------------------------------------
-- 4. Conectar e desconectar (usuário logado; a rota do app confere o "state" do OAuth e passa
--    a chave de cifra do servidor). Reconectar troca o token e mantém a escolha da Deyzi e os
--    horários. A primeira agenda conectada na conta já vira a da Deyzi.
-- ---------------------------------------------------------------------------
create or replace function agenda_google_conectar(
  p_refresh_token text,
  p_email text,
  p_chave_cifra text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_conta uuid := auth_conta_id();
  v_usuario uuid := auth.uid();
  v_id uuid;
begin
  if v_conta is null or v_usuario is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;
  if nullif(p_chave_cifra, '') is null then
    raise exception 'Falta a chave de cifra (DADOS_SENSIVEIS_CHAVE).' using errcode = 'CRM02';
  end if;
  if nullif(p_refresh_token, '') is null then
    raise exception 'O Google não devolveu o token de acesso contínuo.' using errcode = 'CRM02';
  end if;

  insert into integracao_google_agenda (conta_id, usuario_id, refresh_token_criptografado, email, ativo)
  values (
    v_conta, v_usuario, armor(pgp_sym_encrypt(p_refresh_token, p_chave_cifra)), left(p_email, 320), true
  )
  on conflict (conta_id, usuario_id) do update
    set refresh_token_criptografado = excluded.refresh_token_criptografado,
        email = excluded.email,
        ativo = true,
        atualizado_em = now()
  returning id into v_id;

  if not exists (
    select 1 from integracao_google_agenda where conta_id = v_conta and usada_pelo_bot
  ) then
    update integracao_google_agenda set usada_pelo_bot = true, atualizado_em = now() where id = v_id;
  end if;
  return v_id;
end;
$$;

revoke all on function agenda_google_conectar(text, text, text) from public, anon;
grant execute on function agenda_google_conectar(text, text, text) to authenticated;

-- Desconecta a própria agenda e devolve o token decifrado, para o app revogar no Google.
create or replace function agenda_google_desconectar(p_integracao_id uuid, p_chave_cifra text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cifrado text;
begin
  delete from integracao_google_agenda
  where id = p_integracao_id and conta_id = auth_conta_id() and usuario_id = auth.uid()
  returning refresh_token_criptografado into v_cifrado;
  if not found then
    raise exception 'Agenda não encontrada.' using errcode = 'CRM04';
  end if;
  if nullif(p_chave_cifra, '') is null then
    return null;
  end if;
  begin
    return pgp_sym_decrypt(dearmor(v_cifrado), p_chave_cifra);
  exception when others then
    -- Chave trocada: a ligação some do mesmo jeito; sem revogar no Google.
    return null;
  end;
end;
$$;

revoke all on function agenda_google_desconectar(uuid, text) from public, anon;
grant execute on function agenda_google_desconectar(uuid, text) to authenticated;

-- Token decifrado de uma integração da conta (para consultar, criar evento ou revogar).
create or replace function agenda_google_token(
  p_conta_id uuid,
  p_integracao_id uuid,
  p_chave_cifra text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  g integracao_google_agenda%rowtype;
begin
  select * into g from integracao_google_agenda
  where id = p_integracao_id and conta_id = p_conta_id and ativo;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'integracaoId', g.id,
    'usuarioId', g.usuario_id,
    'calendarId', coalesce(g.calendar_id, 'primary'),
    'refreshToken', pgp_sym_decrypt(dearmor(g.refresh_token_criptografado), p_chave_cifra)
  );
end;
$$;

revoke all on function agenda_google_token(uuid, uuid, text) from public, anon, authenticated;
grant execute on function agenda_google_token(uuid, uuid, text) to service_role;

-- A agenda da Deyzi na conta: integração, nome do advogado e horários (null = padrão do app).
create or replace function agenda_do_bot(p_conta_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'integracaoId', g.id,
    'usuarioId', g.usuario_id,
    'nome', u.nome,
    'horarios', g.horarios_bot
  )
  from integracao_google_agenda g
  join usuario u on u.id = g.usuario_id
  where g.conta_id = p_conta_id and g.usada_pelo_bot and g.ativo and u.ativo
  limit 1;
$$;

revoke all on function agenda_do_bot(uuid) from public, anon, authenticated;
grant execute on function agenda_do_bot(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Configurações (usuário logado, sob as regras da conta).
-- ---------------------------------------------------------------------------

-- Qual agenda a Deyzi usa: só admin; a integração precisa ser da conta.
create or replace function agenda_definir_do_bot(p_integracao_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conta uuid := auth_conta_id();
begin
  if v_conta is null or not auth_e_admin() then
    raise exception 'Só administradores escolhem a agenda da Deyzi.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from integracao_google_agenda where id = p_integracao_id and conta_id = v_conta
  ) then
    raise exception 'Agenda não encontrada.' using errcode = 'CRM04';
  end if;
  update integracao_google_agenda set usada_pelo_bot = false, atualizado_em = now()
  where conta_id = v_conta and usada_pelo_bot and id <> p_integracao_id;
  update integracao_google_agenda set usada_pelo_bot = true, atualizado_em = now()
  where id = p_integracao_id and not usada_pelo_bot;
end;
$$;

revoke all on function agenda_definir_do_bot(uuid) from public, anon;
grant execute on function agenda_definir_do_bot(uuid) to authenticated;

-- Horários que a Deyzi oferece: admin ou o dono da agenda. O formato é validado no app
-- (packages/juridico, validarConfigAgenda); aqui só o básico. null volta ao padrão.
create or replace function agenda_definir_horarios(p_integracao_id uuid, p_horarios jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conta uuid := auth_conta_id();
  v_dono uuid;
begin
  select usuario_id into v_dono from integracao_google_agenda
  where id = p_integracao_id and conta_id = v_conta;
  if not found then
    raise exception 'Agenda não encontrada.' using errcode = 'CRM04';
  end if;
  if v_dono <> auth.uid() and not auth_e_admin() then
    raise exception 'Sem permissão para mudar os horários desta agenda.' using errcode = '42501';
  end if;
  if p_horarios is not null and (jsonb_typeof(p_horarios) <> 'object' or length(p_horarios::text) > 4000) then
    raise exception 'Horários inválidos.' using errcode = 'CRM02';
  end if;
  update integracao_google_agenda set horarios_bot = p_horarios, atualizado_em = now()
  where id = p_integracao_id;
end;
$$;

revoke all on function agenda_definir_horarios(uuid, jsonb) from public, anon;
grant execute on function agenda_definir_horarios(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Bot: reunião marcada e "nenhum horário serviu".
-- ---------------------------------------------------------------------------

-- Reunião criada no Google: atividade "reunião" no atendimento (data = início), atendimento
-- para "Reunião agendada" e as tarefas abertas que o bot criou nesse atendimento concluídas
-- (o contato já está marcado).
create or replace function bot_atendimento_marcar_reuniao(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_triagem_id uuid,
  p_inicio timestamptz,
  p_titulo text,
  p_descricao text,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t triagem%rowtype;
  v_etapa uuid;
  v_atividade uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  select * into t from triagem where id = p_triagem_id and conta_id = p_conta_id;
  if not found then
    raise exception 'Triagem não encontrada.' using errcode = 'CRM04';
  end if;

  insert into atividade (
    conta_id, tipo, titulo, descricao, contato_id, negocio_id, data_vencimento, criado_por
  ) values (
    p_conta_id, 'reuniao', left(p_titulo, 200), left(p_descricao, 2000), t.contato_id,
    t.negocio_id, p_inicio, p_usuario_id
  )
  returning id into v_atividade;

  if t.negocio_id is not null then
    update atividade set concluida = true, concluida_em = now(), resultado = 'agendou'
    where conta_id = p_conta_id and negocio_id = t.negocio_id and tipo = 'tarefa'
      and not concluida and criado_por = p_usuario_id;

    select e.id into v_etapa
    from negocio n join etapa e on e.pipeline_id = n.pipeline_id
    where n.id = t.negocio_id and n.conta_id = p_conta_id and e.nome = 'Reunião agendada'
    order by e.ordem
    limit 1;
    if v_etapa is not null then
      update negocio set etapa_id = v_etapa where id = t.negocio_id and etapa_id <> v_etapa;
    end if;
  end if;

  -- E-mail que a pessoa deu para o convite: vai para o contato se ele ainda não tem.
  if p_email ~* '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' and length(p_email) <= 254 then
    update contato set email = lower(p_email)
    where id = t.contato_id and conta_id = p_conta_id and nullif(email, '') is null;
  end if;

  return jsonb_build_object('atividadeId', v_atividade, 'negocioId', t.negocio_id);
end;
$$;

revoke all on function bot_atendimento_marcar_reuniao(uuid, uuid, uuid, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function bot_atendimento_marcar_reuniao(uuid, uuid, uuid, timestamptz, text, text, text) to service_role;

-- Nenhum horário serviu (ou a agenda falhou na hora de marcar): tarefa para a equipe combinar
-- outro horário, hoje às 9h no fuso da conta, se ainda não houver uma aberta com o mesmo título.
create or replace function bot_atendimento_tarefa_equipe(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_triagem_id uuid,
  p_titulo text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  t triagem%rowtype;
  v_fuso text;
  v_id uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  select * into t from triagem where id = p_triagem_id and conta_id = p_conta_id;
  if not found then
    raise exception 'Triagem não encontrada.' using errcode = 'CRM04';
  end if;
  select id into v_id from atividade
  where conta_id = p_conta_id and negocio_id is not distinct from t.negocio_id
    and contato_id = t.contato_id and tipo = 'tarefa' and not concluida and titulo = p_titulo
  limit 1;
  if v_id is not null then
    return v_id;
  end if;
  select fuso_horario into v_fuso from conta where id = p_conta_id;
  insert into atividade (
    conta_id, tipo, titulo, contato_id, negocio_id, data_vencimento, criado_por
  ) values (
    p_conta_id, 'tarefa', left(p_titulo, 200), t.contato_id, t.negocio_id,
    ((now() at time zone v_fuso)::date + time '09:00') at time zone v_fuso, p_usuario_id
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function bot_atendimento_tarefa_equipe(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function bot_atendimento_tarefa_equipe(uuid, uuid, uuid, text) to service_role;
