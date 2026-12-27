-- Processos e publicações (E13, 27/12): regras, permissões e funções do agendador.
-- A busca no DJEN roda no app (lib/processos); aqui ficam a gravação deduplicada, o vínculo
-- automático com o processo cadastrado e a tarefa de aviso.

alter table advogado_monitorado enable row level security;
alter table processo enable row level security;
alter table publicacao enable row level security;

alter table advogado_monitorado
  add constraint advogado_monitorado_oab check (oab ~ '^[0-9]{1,8}$'),
  add constraint advogado_monitorado_uf check (uf ~ '^[A-Z]{2}$'),
  add constraint advogado_monitorado_nome check (char_length(trim(nome)) between 1 and 200);
alter table processo
  add constraint processo_numero check (numero ~ '^[0-9]{20}$');
alter table publicacao
  add constraint publicacao_numero check (numero_processo is null or numero_processo ~ '^[0-9]{20}$'),
  add constraint publicacao_fontes check (
    cardinality(fontes) >= 1 and fontes <@ array['djen', 'dje_am', 'manual']::text[]
  ),
  add constraint publicacao_texto check (char_length(texto) between 1 and 200000);

-- Advogados monitorados: a conta lê; só admin cadastra e altera.
create policy "select_advogado_monitorado" on advogado_monitorado
  for select using (conta_id = auth_conta_id());
create policy "insert_advogado_monitorado" on advogado_monitorado
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_advogado_monitorado" on advogado_monitorado
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id() and auth_e_admin());

-- Processos: a conta lê, cria e altera (vínculo com o atendimento). Sem exclusão.
create policy "select_processo" on processo
  for select using (conta_id = auth_conta_id());
create policy "insert_processo" on processo
  for insert with check (conta_id = auth_conta_id());
create policy "update_processo" on processo
  for update using (conta_id = auth_conta_id()) with check (conta_id = auth_conta_id());

-- Publicações: a conta lê e marca como lida ou liga a um processo. Inserção só pelo
-- agendador (djen_registrar). Sem exclusão: é registro do que saiu no diário.
create policy "select_publicacao" on publicacao
  for select using (conta_id = auth_conta_id());
create policy "update_publicacao" on publicacao
  for update using (conta_id = auth_conta_id()) with check (conta_id = auth_conta_id());

-- Na publicação, o usuário só muda lida_em, lida_por e processo_id; o conteúdo do diário fica
-- como veio. Quem roda sem usuário (agendador) pode atualizar tudo.
create or replace function publicacao_proteger_conteudo()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null and (
    new.chave is distinct from old.chave
    or new.texto is distinct from old.texto
    or new.disponibilizada_em is distinct from old.disponibilizada_em
    or new.numero_processo is distinct from old.numero_processo
    or new.fontes is distinct from old.fontes
    or new.conta_id is distinct from old.conta_id
  ) and coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '') <> 'service_role'
  then
    raise exception 'O conteúdo da publicação não pode ser alterado.' using errcode = 'CRM02';
  end if;
  return new;
end;
$$;

create trigger trg_publicacao_proteger
  before update on publicacao for each row execute function publicacao_proteger_conteudo();

create trigger trg_advogado_monitorado_updated_at
  before update on advogado_monitorado for each row execute function set_updated_at();
create trigger trg_processo_updated_at
  before update on processo for each row execute function set_updated_at();
create trigger trg_publicacao_updated_at
  before update on publicacao for each row execute function set_updated_at();
create trigger trg_advogado_monitorado_auditoria
  after insert or update or delete on advogado_monitorado for each row execute function auditar();
create trigger trg_processo_auditoria
  after insert or update or delete on processo for each row execute function auditar();
create trigger trg_publicacao_auditoria
  after insert or update or delete on publicacao for each row execute function auditar();

-- Processo novo ou ligado a outro número: puxa as publicações já recebidas desse número.
create or replace function processo_ligar_publicacoes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update publicacao set processo_id = new.id
  where conta_id = new.conta_id and numero_processo = new.numero and processo_id is null;
  return new;
end;
$$;

create trigger trg_processo_ligar_publicacoes
  after insert on processo for each row execute function processo_ligar_publicacoes();

-- Quem o agendador deve buscar agora: ativos com pedido de "Buscar agora" ou sem busca há
-- mais de p_intervalo. Devolve também o usuário de sistema "Bot" da conta (autor).
create or replace function djen_monitorados(p_intervalo interval default interval '6 hours')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'contaId', a.conta_id,
    'usuarioId', b.id,
    'nome', a.nome,
    'oab', a.oab,
    'uf', a.uf,
    'ultimaSincronizacaoEm', a.ultima_sincronizacao_em,
    'fusoHorario', c.fuso_horario
  ) order by a.ultima_sincronizacao_em nulls first), '[]'::jsonb)
  from advogado_monitorado a
  join conta c on c.id = a.conta_id
  join lateral (
    select u.id from usuario u
    where u.conta_id = a.conta_id and u.ativo and u.email like 'bot%@sistema.%'
    order by u.criado_em limit 1
  ) b on true
  where a.ativo
    and (a.sincronizar_agora
      or a.ultima_sincronizacao_em is null
      or a.ultima_sincronizacao_em < now() - p_intervalo);
$$;

revoke all on function djen_monitorados(interval) from public, anon, authenticated;
grant execute on function djen_monitorados(interval) to service_role;

-- Grava o resultado de uma busca de um advogado monitorado.
--   p_publicacoes: lista de { chave, fonte, idExterno, disponibilizadaEm, numeroProcesso,
--     tribunal, orgao, tipoComunicacao, tipoDocumento, classe, meio, link, texto };
--   p_erro: mensagem quando a busca falhou (nada é gravado além do erro).
-- Publicação repetida (mesma chave) só ganha a fonte nova. Publicações novas se ligam ao
-- processo cadastrado com o mesmo número. Fora a primeira busca (que só importa o histórico),
-- cria uma tarefa "Ler N publicações novas" para hoje.
create or replace function djen_registrar(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_advogado_id uuid,
  p_publicacoes jsonb,
  p_erro text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a advogado_monitorado%rowtype;
  p jsonb;
  v_novas int := 0;
  v_repetidas int := 0;
  v_id uuid;
  v_fuso text;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  select * into a from advogado_monitorado
  where id = p_advogado_id and conta_id = p_conta_id
  for update;
  if not found then
    raise exception 'Advogado monitorado não encontrado.' using errcode = 'CRM04';
  end if;

  if p_erro is not null then
    update advogado_monitorado
    set ultimo_erro = left(p_erro, 500), sincronizar_agora = false
    where id = a.id;
    return jsonb_build_object('novas', 0, 'repetidas', 0);
  end if;

  for p in select * from jsonb_array_elements(coalesce(p_publicacoes, '[]'::jsonb)) loop
    insert into publicacao (
      conta_id, chave, fontes, id_externo, disponibilizada_em, numero_processo, tribunal, orgao,
      tipo_comunicacao, tipo_documento, classe, meio, link, texto, advogado_monitorado_id,
      processo_id
    ) values (
      p_conta_id, p->>'chave', array[p->>'fonte'], p->>'idExterno',
      (p->>'disponibilizadaEm')::date, nullif(p->>'numeroProcesso', ''), p->>'tribunal',
      p->>'orgao', p->>'tipoComunicacao', p->>'tipoDocumento', p->>'classe', p->>'meio',
      p->>'link', p->>'texto', a.id,
      (select pr.id from processo pr
        where pr.conta_id = p_conta_id and pr.numero = nullif(p->>'numeroProcesso', ''))
    )
    on conflict (conta_id, chave) do nothing
    returning id into v_id;

    if v_id is not null then
      v_novas := v_novas + 1;
    else
      v_repetidas := v_repetidas + 1;
      update publicacao
      set fontes = array(select distinct unnest(fontes || array[p->>'fonte']) order by 1)
      where conta_id = p_conta_id and chave = p->>'chave' and not (p->>'fonte' = any(fontes));
    end if;
    v_id := null;
  end loop;

  if v_novas > 0 and a.ultima_sincronizacao_em is not null then
    select fuso_horario into v_fuso from conta where id = p_conta_id;
    insert into atividade (conta_id, tipo, titulo, descricao, data_vencimento, criado_por)
    values (
      p_conta_id, 'tarefa',
      case when v_novas = 1 then 'Ler 1 publicação nova'
        else 'Ler ' || v_novas || ' publicações novas' end,
      'Saíram no DJEN em nome de ' || a.nome || ' (OAB ' || a.oab || '/' || a.uf
        || '). Veja em Publicações.',
      ((now() at time zone v_fuso)::date + time '18:00') at time zone v_fuso,
      p_usuario_id
    );
  end if;

  update advogado_monitorado
  set ultima_sincronizacao_em = now(), ultimo_erro = null, sincronizar_agora = false
  where id = a.id;

  return jsonb_build_object('novas', v_novas, 'repetidas', v_repetidas);
end;
$$;

revoke all on function djen_registrar(uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function djen_registrar(uuid, uuid, uuid, jsonb, text) to service_role;
