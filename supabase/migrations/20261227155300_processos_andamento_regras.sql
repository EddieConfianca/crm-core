-- Andamento dos processos pelo DataJud (E13, 27/12): movimentações e funções do agendador.

alter table movimentacao enable row level security;

alter table movimentacao
  add constraint movimentacao_nome check (char_length(nome) between 1 and 500);

-- Movimentações: a conta só lê. Gravação só pelo agendador (datajud_registrar); sem alteração
-- nem exclusão, é o registro do que o tribunal informou.
create policy "select_movimentacao" on movimentacao
  for select using (conta_id = auth_conta_id());

create trigger trg_movimentacao_auditoria
  after insert on movimentacao for each row execute function auditar();

-- Processos que o agendador deve consultar: pedido de "Atualizar agora" ou sem consulta há
-- mais de p_intervalo. Só os ligados a um atendimento ou com publicação recebida (os da conta).
create or replace function datajud_pendentes(
  p_intervalo interval default interval '20 hours',
  p_limite int default 50
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(x order by x->>'consultadoEm' nulls first), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', p.id,
      'contaId', p.conta_id,
      'usuarioId', b.id,
      'numero', p.numero,
      'consultadoEm', p.consultado_em
    ) as x
    from processo p
    join lateral (
      select u.id from usuario u
      where u.conta_id = p.conta_id and u.ativo and u.email like 'bot%@sistema.%'
      order by u.criado_em limit 1
    ) b on true
    where p.consultar_agora
      or p.consultado_em is null
      or p.consultado_em < now() - p_intervalo
    order by p.consultar_agora desc, p.consultado_em nulls first
    limit p_limite
  ) q;
$$;

revoke all on function datajud_pendentes(interval, int) from public, anon, authenticated;
grant execute on function datajud_pendentes(interval, int) to service_role;

-- Grava o resultado da consulta de um processo.
--   p_dados: { classe, orgao, assunto, dataAjuizamento, atualizadoNaFonteEm,
--              movimentos: [{ chave, dataHora, codigo, nome, complemento }] } ou null
--            (processo não encontrado na base pública: só marca a consulta);
--   p_erro: mensagem quando a consulta falhou.
-- Campos do processo só são preenchidos quando vazios (o que a equipe digitou vale mais).
create or replace function datajud_registrar(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_processo_id uuid,
  p_dados jsonb,
  p_erro text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  pr processo%rowtype;
  m jsonb;
  v_novas int := 0;
  v_n int;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  select * into pr from processo
  where id = p_processo_id and conta_id = p_conta_id
  for update;
  if not found then
    raise exception 'Processo não encontrado.' using errcode = 'CRM04';
  end if;

  if p_erro is not null then
    update processo
    set ultimo_erro_consulta = left(p_erro, 500), consultar_agora = false, consultado_em = now()
    where id = pr.id;
    return jsonb_build_object('novas', 0);
  end if;

  if p_dados is not null then
    for m in select * from jsonb_array_elements(coalesce(p_dados->'movimentos', '[]'::jsonb)) loop
      insert into movimentacao (conta_id, processo_id, chave, data_hora, codigo, nome, complemento)
      values (
        p_conta_id, pr.id, m->>'chave', (m->>'dataHora')::timestamptz, m->>'codigo',
        left(m->>'nome', 500), left(m->>'complemento', 1000)
      )
      on conflict (processo_id, chave) do nothing;
      get diagnostics v_n = row_count;
      v_novas := v_novas + v_n;
    end loop;

    update processo
    set classe = coalesce(classe, nullif(p_dados->>'classe', '')),
      orgao = coalesce(orgao, nullif(p_dados->>'orgao', '')),
      assunto = coalesce(assunto, nullif(p_dados->>'assunto', '')),
      data_ajuizamento = coalesce(data_ajuizamento, (nullif(p_dados->>'dataAjuizamento', ''))::date),
      atualizado_na_fonte_em = coalesce(
        (nullif(p_dados->>'atualizadoNaFonteEm', ''))::timestamptz, atualizado_na_fonte_em
      )
    where id = pr.id;
  end if;

  update processo
  set consultado_em = now(), consultar_agora = false, ultimo_erro_consulta = null
  where id = pr.id;

  return jsonb_build_object('novas', v_novas);
end;
$$;

revoke all on function datajud_registrar(uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function datajud_registrar(uuid, uuid, uuid, jsonb, text) to service_role;
