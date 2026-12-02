-- Rotas de integração do Atendimento (T7, docs/alinhamento.md).
--
-- As rotas rodam com service_role, então:
--   * toda função recebe p_conta_id (sempre da chave de API, nunca do corpo) e filtra por ele;
--   * toda gravação acontece aqui, numa transação (o PostgREST não abre transação para o app);
--   * o autor é o usuário de sistema "Bot" da chave: definir_autor_integracao() põe o id dele
--     nas claims da transação, e auth.uid() passa a devolvê-lo. Assim auditar(), que lê
--     auth.uid(), registra o Bot sem mudar nada no trigger do core.
--
-- Códigos de erro (mapeados em apps/web/lib/api/erros.ts):
--   CRM01 regra de negócio (422), CRM02 referência de outra conta (400),
--   CRM03 validação de campo (400; detail = campo), CRM04 não encontrado (404),
--   CRM05 conflito (409).

-- ---------------------------------------------------------------------------
-- 1. Autor das ações da integração.
-- ---------------------------------------------------------------------------
create or replace function definir_autor_integracao(p_conta_id uuid, p_usuario_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_conta_id is null or not exists (
    select 1 from usuario where id = p_usuario_id and conta_id = p_conta_id and ativo
  ) then
    raise exception 'Usuário de sistema inválido para a conta'
      using errcode = '42501';
  end if;
  -- is_local = true: vale só até o fim da transação da requisição.
  perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', p_usuario_id, 'role', 'service_role')::text,
    true
  );
end;
$$;

-- Só as funções abaixo (dono postgres) chamam; nem service_role chama direto.
revoke all on function definir_autor_integracao(uuid, uuid) from public, anon, authenticated, service_role;

-- Conta uso diário no dia corrente do fuso da conta.
create or replace function integracao_somar_uso(p_conta_id uuid, p_coluna text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dia date;
begin
  if p_coluna not in ('triagens', 'mensagens_recebidas') then
    raise exception 'Coluna de uso inválida: %', p_coluna;
  end if;
  select (now() at time zone fuso_horario)::date into v_dia from conta where id = p_conta_id;
  execute format(
    'insert into uso_diario (conta_id, dia, %1$I) values ($1, $2, 1)
     on conflict (conta_id, dia) do update set %1$I = uso_diario.%1$I + 1',
    p_coluna
  ) using p_conta_id, v_dia;
end;
$$;

revoke all on function integracao_somar_uso(uuid, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. POST /integracoes/atendimento/conversas
--    Contato (origem whatsapp) + telefone + negócio na 1ª etapa do pipeline padrão
--    + conversa + triagem, tudo ou nada. Número já cadastrado (com ou sem o 9º dígito)
--    não vira contato novo: devolve { conflito: 'contato', contatoId }.
-- ---------------------------------------------------------------------------
create or replace function integracao_atendimento_criar_conversa(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_instancia text,
  p_numero text,          -- só dígitos, como chegou do WhatsApp
  p_ddd text,             -- já normalizado pela API
  p_telefone text,        -- já normalizado pela API
  p_nome text,
  p_roteiro text,
  p_versao_regras text,
  p_etapa_atual text,
  p_servico_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existente uuid;
  v_pipeline uuid;
  v_etapa uuid;
  v_contato uuid;
  v_telefone uuid;
  v_negocio uuid;
  v_conversa uuid;
  v_triagem uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  if not exists (
    select 1 from canal_whatsapp
    where conta_id = p_conta_id and instancia = p_instancia and ativo
  ) then
    raise exception 'Canal de WhatsApp não encontrado.' using errcode = 'CRM04';
  end if;

  if p_servico_id is not null and not exists (
    select 1 from servico where id = p_servico_id and conta_id = p_conta_id
  ) then
    raise exception 'Serviço não encontrado.' using errcode = 'CRM04';
  end if;

  v_existente := buscar_contato_por_numero(p_conta_id, p_numero);
  if v_existente is not null then
    return jsonb_build_object('conflito', 'contato', 'contatoId', v_existente);
  end if;

  select p.id into v_pipeline
  from pipeline p
  where p.conta_id = p_conta_id and p.padrao
  limit 1;
  select e.id into v_etapa
  from etapa e
  where e.pipeline_id = v_pipeline
  order by e.ordem
  limit 1;
  if v_etapa is null then
    raise exception 'A conta não tem pipeline padrão com etapas.' using errcode = 'CRM01';
  end if;

  insert into contato (conta_id, nome, origem, origem_detalhe, criado_por)
  values (p_conta_id, p_nome, 'whatsapp', 'bot:' || p_roteiro, p_usuario_id)
  returning id into v_contato;

  insert into telefone_contato (
    conta_id, contato_id, ddd, telefone_normalizado, telefone_original, label, principal
  ) values (p_conta_id, v_contato, p_ddd, p_telefone, p_numero, 'whatsapp', true)
  returning id into v_telefone;

  insert into negocio (conta_id, contato_id, servico_id, pipeline_id, etapa_id, criado_por)
  values (p_conta_id, v_contato, p_servico_id, v_pipeline, v_etapa, p_usuario_id)
  returning id into v_negocio;

  insert into conversa (conta_id, contato_id, numero_whatsapp, instancia)
  values (p_conta_id, v_contato, p_numero, p_instancia)
  returning id into v_conversa;

  insert into triagem (
    conta_id, conversa_id, contato_id, negocio_id, servico_id, roteiro, versao_regras, etapa_atual
  ) values (
    p_conta_id, v_conversa, v_contato, v_negocio, p_servico_id, p_roteiro, p_versao_regras,
    p_etapa_atual
  )
  returning id into v_triagem;

  return jsonb_build_object(
    'contatoId', v_contato,
    'telefoneId', v_telefone,
    'negocioId', v_negocio,
    'pipelineId', v_pipeline,
    'etapaId', v_etapa,
    'conversaId', v_conversa,
    'triagemId', v_triagem
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. POST /integracoes/atendimento/conversas/:id/mensagens (idempotente por id_externo)
-- ---------------------------------------------------------------------------
create or replace function integracao_atendimento_gravar_mensagem(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid,
  p_autor autor_mensagem,
  p_tipo tipo_mensagem,
  p_conteudo text,
  p_midia_caminho text,
  p_id_externo text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_conversa uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  if not exists (select 1 from conversa where id = p_conversa_id and conta_id = p_conta_id) then
    raise exception 'Conversa não encontrada.' using errcode = 'CRM04';
  end if;

  insert into mensagem (
    conta_id, conversa_id, autor, tipo, conteudo, midia_caminho, id_externo, autor_usuario_id
  ) values (
    p_conta_id, p_conversa_id, p_autor, p_tipo, p_conteudo, p_midia_caminho, p_id_externo,
    case when p_autor = 'bot' then p_usuario_id end
  )
  on conflict (conta_id, id_externo) do nothing
  returning id into v_id;

  if v_id is null then
    select id, conversa_id into v_id, v_conversa
    from mensagem
    where conta_id = p_conta_id and id_externo = p_id_externo;
    if v_conversa <> p_conversa_id then
      raise exception 'id_externo já usado em outra conversa.' using errcode = 'CRM05';
    end if;
    return jsonb_build_object('id', v_id, 'criada', false);
  end if;

  if p_autor = 'cliente' then
    perform integracao_somar_uso(p_conta_id, 'mensagens_recebidas');
  end if;
  return jsonb_build_object('id', v_id, 'criada', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. PATCH /integracoes/atendimento/triagens/:id
-- ---------------------------------------------------------------------------
create or replace function integracao_atendimento_atualizar_triagem(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_triagem_id uuid,
  p_etapa_atual text,
  p_campos jsonb,
  p_tentativas_invalidas integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_desfecho desfecho_triagem;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  select desfecho into v_desfecho
  from triagem
  where id = p_triagem_id and conta_id = p_conta_id
  for update;
  if not found then
    raise exception 'Triagem não encontrada.' using errcode = 'CRM04';
  end if;
  if v_desfecho <> 'em_andamento' then
    raise exception 'Triagem já concluída.' using errcode = 'CRM05';
  end if;

  update triagem set
    etapa_atual = coalesce(p_etapa_atual, etapa_atual),
    campos = campos || coalesce(p_campos, '{}'::jsonb),
    tentativas_invalidas = coalesce(p_tentativas_invalidas, tentativas_invalidas)
  where id = p_triagem_id and conta_id = p_conta_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. POST /integracoes/atendimento/triagens/:id/concluir
--    Desfecho + campos personalizados do negócio + etapa + nota-resumo + evento.
--    p_campos: { nome_interno: valor } (campos de negócio ativos da conta).
-- ---------------------------------------------------------------------------
create or replace function integracao_atendimento_concluir_triagem(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_triagem_id uuid,
  p_desfecho desfecho_triagem,
  p_motivo text,
  p_campos jsonb,
  p_etapa_id uuid,
  p_resumo text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t triagem%rowtype;
  v_negocio negocio%rowtype;
  v_pipeline uuid;
  v_campo campo_personalizado%rowtype;
  v_chave text;
  v_json jsonb;
  v_valor text;
  v_existente uuid;
  v_nota uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  if p_desfecho = 'em_andamento' then
    raise exception 'Desfecho inválido.' using errcode = 'CRM03', detail = 'desfecho';
  end if;

  select * into t from triagem where id = p_triagem_id and conta_id = p_conta_id for update;
  if not found then
    raise exception 'Triagem não encontrada.' using errcode = 'CRM04';
  end if;
  if t.desfecho <> 'em_andamento' then
    raise exception 'Triagem já concluída.' using errcode = 'CRM05';
  end if;

  select * into v_negocio
  from negocio
  where id = t.negocio_id and conta_id = p_conta_id and deletado_em is null;
  if not found and (p_etapa_id is not null or coalesce(p_campos, '{}'::jsonb) <> '{}'::jsonb) then
    raise exception 'Triagem sem negócio: não há onde gravar campos ou etapa.'
      using errcode = 'CRM01';
  end if;

  -- Campos personalizados do negócio, validados pelo tipo do campo.
  for v_chave, v_json in select key, value from jsonb_each(coalesce(p_campos, '{}'::jsonb))
  loop
    select * into v_campo
    from campo_personalizado
    where conta_id = p_conta_id and entidade = 'negocio' and nome_interno = v_chave and ativo;
    if not found then
      raise exception 'Campo personalizado não encontrado.'
        using errcode = 'CRM03', detail = 'campos.' || v_chave;
    end if;

    v_valor := case jsonb_typeof(v_json)
      when 'null' then null
      when 'string' then v_json #>> '{}'
      else v_json::text
    end;

    if v_valor is not null then
      if (v_campo.tipo = 'numero' and jsonb_typeof(v_json) <> 'number')
        or (v_campo.tipo = 'booleano' and jsonb_typeof(v_json) <> 'boolean')
        or (v_campo.tipo in ('texto', 'selecao', 'data') and jsonb_typeof(v_json) <> 'string')
        or (v_campo.tipo = 'data' and v_valor !~ '^\d{4}-\d{2}-\d{2}$')
        or (v_campo.tipo = 'selecao' and not coalesce(v_campo.opcoes, '[]'::jsonb) ? v_valor)
      then
        raise exception 'Valor inválido para o campo %.', v_campo.label
          using errcode = 'CRM03', detail = 'campos.' || v_chave;
      end if;
      if v_campo.tipo = 'data' then
        begin
          perform v_valor::date;
        exception when others then
          raise exception 'Valor inválido para o campo %.', v_campo.label
            using errcode = 'CRM03', detail = 'campos.' || v_chave;
        end;
      end if;
    end if;

    select id into v_existente
    from valor_campo_personalizado
    where conta_id = p_conta_id and campo_id = v_campo.id and entidade_id = v_negocio.id
    order by criado_em
    limit 1;
    if v_existente is null then
      insert into valor_campo_personalizado (conta_id, campo_id, entidade_id, valor)
      values (p_conta_id, v_campo.id, v_negocio.id, v_valor);
    else
      update valor_campo_personalizado set valor = v_valor where id = v_existente;
    end if;
  end loop;

  -- Etapa: qualquer etapa da conta; muda o pipeline junto se for de outro pipeline.
  if p_etapa_id is not null then
    select e.pipeline_id into v_pipeline
    from etapa e
    join pipeline p on p.id = e.pipeline_id
    where e.id = p_etapa_id and p.conta_id = p_conta_id;
    if v_pipeline is null then
      raise exception 'Etapa não encontrada.' using errcode = 'CRM04';
    end if;
    update negocio set pipeline_id = v_pipeline, etapa_id = p_etapa_id
    where id = v_negocio.id
      and (pipeline_id, etapa_id) is distinct from (v_pipeline, p_etapa_id);
  end if;

  update triagem set
    desfecho = p_desfecho,
    motivo_desfecho = p_motivo,
    concluida_em = now()
  where id = t.id;

  -- Encaminhar a humano: o bot para de responder nesta conversa.
  if p_desfecho = 'humano' then
    update conversa set status = 'humano'
    where id = t.conversa_id and conta_id = p_conta_id and status = 'bot';
  end if;

  if nullif(trim(coalesce(p_resumo, '')), '') is not null then
    insert into nota (conta_id, conteudo, contato_id, negocio_id, criado_por)
    values (p_conta_id, p_resumo, t.contato_id, v_negocio.id, p_usuario_id)
    returning id into v_nota;
  end if;

  insert into evento (conta_id, tipo, payload, criado_em)
  values (
    p_conta_id,
    'triagem.concluida',
    jsonb_build_object(
      'triagemId', t.id,
      'conversaId', t.conversa_id,
      'contatoId', t.contato_id,
      'negocioId', v_negocio.id,
      'servicoId', t.servico_id,
      'roteiro', t.roteiro,
      'versaoRegras', t.versao_regras,
      'desfecho', p_desfecho,
      'motivo', p_motivo
    ),
    clock_timestamp()
  );

  perform integracao_somar_uso(p_conta_id, 'triagens');

  return jsonb_build_object(
    'triagemId', t.id,
    'negocioId', v_negocio.id,
    'etapaId', (select etapa_id from negocio where id = v_negocio.id),
    'notaId', v_nota
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. POST /integracoes/atendimento/consentimentos
-- ---------------------------------------------------------------------------
create or replace function integracao_atendimento_registrar_consentimento(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid,
  p_finalidade text,
  p_versao_texto text,
  p_aceito_em timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contato uuid;
  v_id uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  select contato_id into v_contato
  from conversa
  where id = p_conversa_id and conta_id = p_conta_id;
  if v_contato is null then
    raise exception 'Conversa não encontrada.' using errcode = 'CRM04';
  end if;

  insert into consentimento (conta_id, contato_id, conversa_id, finalidade, versao_texto, aceito_em)
  values (p_conta_id, v_contato, p_conversa_id, p_finalidade, p_versao_texto, p_aceito_em)
  returning id into v_id;
  return v_id;
end;
$$;

-- Só a integração (service_role) executa.
do $$
declare
  f text;
begin
  foreach f in array array[
    'integracao_atendimento_criar_conversa(uuid, uuid, text, text, text, text, text, text, text, text, uuid)',
    'integracao_atendimento_gravar_mensagem(uuid, uuid, uuid, autor_mensagem, tipo_mensagem, text, text, text)',
    'integracao_atendimento_atualizar_triagem(uuid, uuid, uuid, text, jsonb, integer)',
    'integracao_atendimento_concluir_triagem(uuid, uuid, uuid, desfecho_triagem, text, jsonb, uuid, text)',
    'integracao_atendimento_registrar_consentimento(uuid, uuid, uuid, text, text, timestamptz)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Auditoria também nas tabelas que a integração altera (CLAUDE.md, regra 8).
--    mensagem fica de fora: o histórico já é o registro, e dobraria as linhas.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['conversa', 'triagem', 'consentimento', 'valor_campo_personalizado']
  loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function auditar()',
      'trg_' || t || '_auditoria', t);
  end loop;
end;
$$;
