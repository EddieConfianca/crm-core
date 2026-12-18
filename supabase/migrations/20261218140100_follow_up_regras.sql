-- Follow-up (18/12): a equipe devolve a conversa ao bot; sem resposta, a Deyzi manda lembretes
-- nos intervalos do funil; esgotados, encerra a conversa e o atendimento vai para Perdido.

alter table follow_up_funil enable row level security;
alter table follow_up enable row level security;

-- Lembretes: lista de 1 a 6 itens { horas: 1..720, texto: 1..1000 caracteres }.
create or replace function follow_up_lembretes_validos(p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) between 1 and 6
    and not exists (
      select 1 from jsonb_array_elements(p) l
      where jsonb_typeof(l->'horas') <> 'number'
        or (l->>'horas')::numeric not between 1 and 720
        or (l->>'horas')::numeric <> trunc((l->>'horas')::numeric)
        or jsonb_typeof(l->'texto') <> 'string'
        or char_length(l->>'texto') not between 1 and 1000
    );
$$;

alter table follow_up_funil
  add constraint follow_up_funil_lembretes check (follow_up_lembretes_validos(lembretes));
alter table follow_up
  add constraint follow_up_lembretes check (follow_up_lembretes_validos(lembretes)),
  add constraint follow_up_enviados check (enviados >= 0);

-- Um follow-up ativo por conversa.
create unique index unico_follow_up_ativo on follow_up (conversa_id) where status = 'ativo';

-- Funil: a conta lê; só admin configura.
create policy "select_follow_up_funil" on follow_up_funil
  for select using (conta_id = auth_conta_id());
create policy "insert_follow_up_funil" on follow_up_funil
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_follow_up_funil" on follow_up_funil
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id() and auth_e_admin());

-- Follow-up: a conta lê, cria (devolver ao bot) e cancela (assumir de novo).
create policy "select_follow_up" on follow_up
  for select using (conta_id = auth_conta_id());
create policy "insert_follow_up" on follow_up
  for insert with check (conta_id = auth_conta_id());
create policy "update_follow_up" on follow_up
  for update using (conta_id = auth_conta_id()) with check (conta_id = auth_conta_id());

create trigger trg_follow_up_funil_updated_at
  before update on follow_up_funil for each row execute function set_updated_at();
create trigger trg_follow_up_updated_at
  before update on follow_up for each row execute function set_updated_at();
create trigger trg_follow_up_funil_auditoria
  after insert or update or delete on follow_up_funil for each row execute function auditar();
create trigger trg_follow_up_auditoria
  after insert or update or delete on follow_up for each row execute function auditar();

-- Fim do follow-up pelo bot (service_role):
--   'esgotado'   — lembretes acabaram sem resposta: conversa encerrada e atendimento Perdido
--                  ("Sem resposta aos lembretes");
--   'sem_janela' — Instagram/Facebook fora das 24 h da Meta: a conversa volta para a fila da
--                  equipe ("Precisa de humano") com uma tarefa para chamar a pessoa;
--   'respondido' — a pessoa respondeu (a Deyzi retoma);
--   'cancelado'  — alguém assumiu a conversa antes.
create or replace function bot_follow_up_fim(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_follow_up_id uuid,
  p_motivo text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f follow_up%rowtype;
  t triagem%rowtype;
  v_etapa uuid;
  v_contato uuid;
  v_nome text;
  v_fuso text;
begin
  if p_motivo not in ('esgotado', 'sem_janela', 'respondido', 'cancelado') then
    raise exception 'Motivo inválido: %', p_motivo using errcode = 'CRM02';
  end if;
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  select * into f from follow_up
  where id = p_follow_up_id and conta_id = p_conta_id and status = 'ativo'
  for update;
  if not found then
    return;
  end if;

  update follow_up
  set status = case p_motivo
      when 'esgotado' then 'esgotado'::status_follow_up
      when 'respondido' then 'respondido'::status_follow_up
      else 'cancelado'::status_follow_up
    end
  where id = f.id;

  if p_motivo = 'esgotado' then
    update conversa set status = 'encerrada', encerrada_em = now(), assumida_por = null
    where id = f.conversa_id and conta_id = p_conta_id and status <> 'encerrada';

    select * into t from triagem
    where conversa_id = f.conversa_id and conta_id = p_conta_id
    order by criado_em desc limit 1;
    if t.negocio_id is not null then
      select e.id into v_etapa
      from negocio n join etapa e on e.pipeline_id = n.pipeline_id
      where n.id = t.negocio_id and e.tipo = 'perdida'
      order by e.ordem limit 1;
      if v_etapa is not null then
        update negocio
        set etapa_id = v_etapa, motivo_perda = 'Sem resposta aos lembretes'
        where id = t.negocio_id and conta_id = p_conta_id and status = 'aberto';
      end if;
    end if;
  elsif p_motivo = 'sem_janela' then
    update conversa set status = 'humano', assumida_por = null
    where id = f.conversa_id and conta_id = p_conta_id and status = 'bot';

    select c.contato_id, ct.nome into v_contato, v_nome
    from conversa c join contato ct on ct.id = c.contato_id
    where c.id = f.conversa_id;
    select * into t from triagem
    where conversa_id = f.conversa_id and conta_id = p_conta_id
    order by criado_em desc limit 1;
    select fuso_horario into v_fuso from conta where id = p_conta_id;
    insert into atividade (
      conta_id, tipo, titulo, descricao, contato_id, negocio_id, data_vencimento, criado_por
    ) values (
      p_conta_id, 'tarefa',
      left('Chamar ' || coalesce(v_nome, 'o lead') || ': lembrete fora da janela da Meta', 200),
      'Passaram 24 h da última mensagem pelo Instagram/Facebook: a Meta não deixa o bot mandar o lembrete. Chame a pessoa por outro meio ou responda pelo CRM (até 7 dias).',
      v_contato, t.negocio_id,
      ((now() at time zone v_fuso)::date + time '09:00') at time zone v_fuso, p_usuario_id
    );
  end if;
end;
$$;

revoke all on function bot_follow_up_fim(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function bot_follow_up_fim(uuid, uuid, uuid, text) to service_role;

-- Lembrete enviado pelo bot: conta mais um e marca o próximo (autor "Bot" na auditoria).
create or replace function bot_follow_up_enviado(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_follow_up_id uuid,
  p_proximo_em timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  update follow_up set enviados = enviados + 1, proximo_em = p_proximo_em
  where id = p_follow_up_id and conta_id = p_conta_id and status = 'ativo';
end;
$$;

revoke all on function bot_follow_up_enviado(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function bot_follow_up_enviado(uuid, uuid, uuid, timestamptz) to service_role;
