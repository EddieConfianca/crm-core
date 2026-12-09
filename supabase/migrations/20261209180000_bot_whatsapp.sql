-- Bot de triagem no WhatsApp (E8): a Evolution manda as mensagens direto para o app
-- (webhook interno, apps/web/app/api/interno/whatsapp), sem n8n.
--
-- Mesmas regras das rotas de integração (20261202150000_integracao_atendimento.sql):
--   * o app chama com service_role; toda função recebe p_conta_id e filtra por ele. A conta
--     vem do canal_whatsapp da instância configurada no servidor, nunca do corpo da mensagem;
--   * o autor é o usuário de sistema "Bot" (definir_autor_integracao), para a auditoria;
--   * erros: CRM01 regra (422), CRM03 validação (400), CRM04 não encontrado (404).

-- ---------------------------------------------------------------------------
-- 1. estado_bot (tabela do schema Drizzle, migration 20261209172906_estado_bot.sql)
--    Estado técnico do motor de diálogo. Sem auditoria: muda a cada mensagem e não é dado
--    de negócio (as respostas vão para triagem.campos, que é auditada).
-- ---------------------------------------------------------------------------
alter table estado_bot enable row level security;

create policy "select_estado_bot" on estado_bot
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create trigger trg_estado_bot_updated_at before update on estado_bot
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Contexto do bot: conta, usuário de sistema Bot e nome do escritório pela instância.
--    O nome com que o bot se apresenta é o do canal (canal_whatsapp.nome_escritorio,
--    configurável por conta); vazio = nome da conta.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_contexto(p_instancia text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_canal canal_whatsapp%rowtype;
  v_conta conta%rowtype;
  v_bot uuid;
begin
  select * into v_canal from canal_whatsapp where instancia = p_instancia and ativo;
  if not found then
    raise exception 'Canal de WhatsApp não encontrado.' using errcode = 'CRM04';
  end if;
  select * into v_conta from conta where id = v_canal.conta_id;
  if not exists (
    select 1 from conta_modulo
    where conta_id = v_canal.conta_id and modulo = 'atendimento' and ativo
  ) then
    raise exception 'Módulo Atendimento inativo.' using errcode = 'CRM01';
  end if;
  -- Usuário de sistema criado pelo seed da conta (bot@sistema.<slug>.local).
  select id into v_bot
  from usuario
  where conta_id = v_canal.conta_id and ativo and email like 'bot%@sistema.%'
  order by criado_em
  limit 1;
  if v_bot is null then
    raise exception 'Conta sem usuário de sistema Bot.' using errcode = 'CRM01';
  end if;
  return jsonb_build_object(
    'contaId', v_conta.id,
    'usuarioId', v_bot,
    'nomeConta', v_conta.nome,
    'nomeEscritorio', coalesce(nullif(trim(v_canal.nome_escritorio), ''), v_conta.nome),
    'fusoHorario', v_conta.fuso_horario,
    'canalId', v_canal.id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Mensagem do cliente: acha ou abre a conversa e grava a mensagem (idempotente pelo
--    id da mensagem no WhatsApp). Contato novo vira lead já na primeira mensagem, com o bot
--    ligado ou não: contato (nome do perfil, origem whatsapp, detalhe p_origem_detalhe, ex.:
--    "WhatsApp (tráfego pago)") e telefone.
--    Número que já é contato da conta: a conversa abre com a equipe (status humano) e o
--    bot não fala. Bot desligado (BOT_ATIVO=false): contato novo também abre com a equipe.
--    Conversa encerrada que recebe mensagem volta para a equipe.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_receber(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_instancia text,
  p_numero text,          -- só dígitos, como chegou do WhatsApp
  p_ddd text,             -- já normalizado pelo app
  p_telefone text,        -- já normalizado pelo app
  p_nome text,
  p_bot_ativo boolean,
  p_id_externo text,
  p_tipo tipo_mensagem,
  p_conteudo text,
  p_origem_detalhe text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conversa conversa%rowtype;
  v_contato uuid;
  v_contato_novo boolean := false;
  v_nova boolean := false;
  v_msg jsonb;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  if not exists (
    select 1 from canal_whatsapp
    where conta_id = p_conta_id and instancia = p_instancia and ativo
  ) then
    raise exception 'Canal de WhatsApp não encontrado.' using errcode = 'CRM04';
  end if;
  if coalesce(p_id_externo, '') = '' then
    raise exception 'Mensagem sem id.' using errcode = 'CRM03', detail = 'idExterno';
  end if;

  -- Duas mensagens do mesmo número ao mesmo tempo não abrem duas conversas.
  perform pg_advisory_xact_lock(hashtextextended(p_conta_id::text || ':' || p_numero, 0));

  select * into v_conversa
  from conversa
  where conta_id = p_conta_id and numero_whatsapp = p_numero;

  if not found then
    v_contato := buscar_contato_por_numero(p_conta_id, p_numero);
    if v_contato is null then
      insert into contato (conta_id, nome, origem, origem_detalhe, criado_por)
      values (
        p_conta_id, p_nome, 'whatsapp', nullif(left(trim(coalesce(p_origem_detalhe, '')), 200), ''),
        p_usuario_id
      )
      returning id into v_contato;
      insert into telefone_contato (
        conta_id, contato_id, ddd, telefone_normalizado, telefone_original, label, principal
      ) values (p_conta_id, v_contato, p_ddd, p_telefone, p_numero, 'whatsapp', true);
      v_contato_novo := true;
    end if;

    insert into conversa (conta_id, contato_id, numero_whatsapp, instancia, status)
    values (
      p_conta_id, v_contato, p_numero, p_instancia,
      case when v_contato_novo and p_bot_ativo then 'bot' else 'humano' end::status_conversa
    )
    returning * into v_conversa;
    v_nova := true;
  elsif v_conversa.status = 'encerrada' then
    update conversa set status = 'humano', encerrada_em = null
    where id = v_conversa.id
    returning * into v_conversa;
  end if;

  v_msg := integracao_atendimento_gravar_mensagem(
    p_conta_id, p_usuario_id, v_conversa.id, 'cliente', p_tipo, p_conteudo, null, p_id_externo
  );

  return jsonb_build_object(
    'conversaId', v_conversa.id,
    'contatoId', v_conversa.contato_id,
    'status', v_conversa.status,
    'conversaNova', v_nova,
    'contatoNovo', v_contato_novo,
    'mensagemId', v_msg->>'id',
    'mensagemNova', (v_msg->>'criada')::boolean
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Assunto identificado: abre o atendimento (negócio) na 1ª etapa do funil padrão (na
--    conta mestre, Comercial / "Triagem pelo bot", que é onde fica quem abandona no meio),
--    com o benefício do roteiro (é o que marca o benefício no cliente), e a triagem.
--    Idempotente: devolve a triagem que já existir.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_iniciar_triagem(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid,
  p_roteiro text,
  p_versao_regras text,
  p_etapa_atual text,
  p_servico_nome text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contato uuid;
  v_servico uuid;
  v_pipeline uuid;
  v_etapa uuid;
  v_negocio uuid;
  v_triagem uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  select contato_id into v_contato
  from conversa
  where id = p_conversa_id and conta_id = p_conta_id
  for update;
  if v_contato is null then
    raise exception 'Conversa não encontrada.' using errcode = 'CRM04';
  end if;

  select id, negocio_id into v_triagem, v_negocio
  from triagem
  where conversa_id = p_conversa_id and conta_id = p_conta_id
  order by criado_em desc
  limit 1;
  if v_triagem is not null then
    return jsonb_build_object('triagemId', v_triagem, 'negocioId', v_negocio, 'criada', false);
  end if;

  select id into v_servico
  from servico
  where conta_id = p_conta_id and nome = p_servico_nome
  order by ativo desc, criado_em
  limit 1;

  select p.id into v_pipeline from pipeline p where p.conta_id = p_conta_id and p.padrao limit 1;
  select e.id into v_etapa from etapa e where e.pipeline_id = v_pipeline order by e.ordem limit 1;
  if v_etapa is null then
    raise exception 'A conta não tem pipeline padrão com etapas.' using errcode = 'CRM01';
  end if;

  insert into negocio (conta_id, contato_id, servico_id, pipeline_id, etapa_id, criado_por)
  values (p_conta_id, v_contato, v_servico, v_pipeline, v_etapa, p_usuario_id)
  returning id into v_negocio;

  insert into triagem (
    conta_id, conversa_id, contato_id, negocio_id, servico_id, roteiro, versao_regras, etapa_atual
  ) values (
    p_conta_id, p_conversa_id, v_contato, v_negocio, v_servico, p_roteiro, p_versao_regras,
    p_etapa_atual
  )
  returning id into v_triagem;

  return jsonb_build_object('triagemId', v_triagem, 'negocioId', v_negocio, 'criada', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Estado do motor entre mensagens.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_salvar_estado(
  p_conta_id uuid,
  p_conversa_id uuid,
  p_estado jsonb,
  p_processado_ate timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from conversa where id = p_conversa_id and conta_id = p_conta_id) then
    raise exception 'Conversa não encontrada.' using errcode = 'CRM04';
  end if;
  insert into estado_bot (conta_id, conversa_id, estado, processado_ate)
  values (p_conta_id, p_conversa_id, p_estado, p_processado_ate)
  on conflict (conversa_id) do update set
    estado = excluded.estado,
    processado_ate = greatest(
      estado_bot.processado_ate, coalesce(excluded.processado_ate, estado_bot.processado_ate)
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Nome que a pessoa disse ao bot: só no contato que o próprio bot criou.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_nomear_contato(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid,
  p_nome text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  if nullif(trim(coalesce(p_nome, '')), '') is null then
    raise exception 'Nome vazio.' using errcode = 'CRM03', detail = 'nome';
  end if;
  update contato ct set nome = left(trim(p_nome), 200)
  from conversa c
  where c.id = p_conversa_id and c.conta_id = p_conta_id
    and ct.id = c.contato_id and ct.conta_id = p_conta_id
    and ct.criado_por = p_usuario_id
    and ct.nome is distinct from left(trim(p_nome), 200);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Passa a conversa para a equipe (erro do sistema, mensagem depois do desfecho).
--    Só se o bot ainda estiver nela; quem assumiu continua.
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_passar_para_equipe(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  update conversa set status = 'humano'
  where id = p_conversa_id and conta_id = p_conta_id and status = 'bot';
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Dado sensível (CPF digitado na conversa, laudo do B4) cifrado com pgcrypto em
--    dado_sensivel (CLAUDE.md, regra 6). A chave fica no .env do servidor
--    (DADOS_SENSIVEIS_CHAVE) e chega por argumento; nunca fica no banco.
--    Auditoria sem o valor (dado_sensivel não tem o trigger genérico, que gravaria tudo).
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_guardar_sensivel(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_conversa_id uuid,
  p_tipo text,
  p_valor text,
  p_chave_cifra text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_contato uuid;
  v_id uuid;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);
  if nullif(p_chave_cifra, '') is null then
    raise exception 'Chave de cifra ausente para dado sensível.' using errcode = 'CRM01';
  end if;
  if nullif(trim(coalesce(p_tipo, '')), '') is null or coalesce(p_valor, '') = '' then
    raise exception 'Dado sensível vazio.' using errcode = 'CRM03', detail = 'valor';
  end if;
  select contato_id into v_contato
  from conversa
  where id = p_conversa_id and conta_id = p_conta_id;
  if v_contato is null then
    raise exception 'Conversa não encontrada.' using errcode = 'CRM04';
  end if;

  insert into dado_sensivel (conta_id, contato_id, tipo, valor_cifrado)
  values (p_conta_id, v_contato, p_tipo, armor(pgp_sym_encrypt(p_valor, p_chave_cifra)))
  returning id into v_id;

  insert into registro_auditoria (
    conta_id, usuario_id, entidade, entidade_id, acao, valor_novo, criado_em
  ) values (
    p_conta_id, p_usuario_id, 'dado_sensivel', v_id, 'criar',
    jsonb_build_object('tipo', p_tipo, 'contatoId', v_contato)::text,
    clock_timestamp()
  );
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Desfecho: usa integracao_atendimento_concluir_triagem (resultado, campos do
--    atendimento, etapa, nota com o resumo, evento) e completa com o que é do bot:
--      * campos do atendimento que a conta não tem (ou desativou) são ignorados, não erro;
--      * etapa pelo nome, no funil do atendimento (Qualificado, Com a equipe, Desqualificado);
--        etapa que a conta não tem: o atendimento fica onde está;
--      * motivo da perda = motivo do desfecho, quando a etapa é de perda;
--      * tarefa de retorno quando o motor pede (ex.: sem laudo, 60 dias), às 9h no fuso da conta;
--      * dados sensíveis cifrados (bot_atendimento_guardar_sensivel).
-- ---------------------------------------------------------------------------
create or replace function bot_atendimento_concluir(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_triagem_id uuid,
  p_desfecho desfecho_triagem,
  p_motivo text,
  p_campos jsonb,
  p_etapa_nome text,
  p_resumo text,
  p_retorno_dias integer,
  p_retorno_titulo text,
  p_sensiveis jsonb,      -- [{ "tipo": "laudo", "valor": "..." }]
  p_chave_cifra text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  t triagem%rowtype;
  v_pipeline uuid;
  v_etapa uuid;
  v_tipo_etapa tipo_etapa;
  v_campos jsonb;
  v_r jsonb;
  v_fuso text;
  v_atividade uuid;
  v_item jsonb;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  select * into t from triagem where id = p_triagem_id and conta_id = p_conta_id;
  if not found then
    raise exception 'Triagem não encontrada.' using errcode = 'CRM04';
  end if;

  select coalesce(jsonb_object_agg(c.key, c.value), '{}'::jsonb) into v_campos
  from jsonb_each(coalesce(p_campos, '{}'::jsonb)) c
  where exists (
    select 1 from campo_personalizado cp
    where cp.conta_id = p_conta_id and cp.entidade = 'negocio' and cp.ativo
      and cp.nome_interno = c.key
  );

  if p_etapa_nome is not null and t.negocio_id is not null then
    select n.pipeline_id into v_pipeline from negocio n where n.id = t.negocio_id;
    select e.id, e.tipo into v_etapa, v_tipo_etapa
    from etapa e
    where e.pipeline_id = v_pipeline and e.nome = p_etapa_nome
    order by e.ordem
    limit 1;
  end if;

  v_r := integracao_atendimento_concluir_triagem(
    p_conta_id, p_usuario_id, p_triagem_id, p_desfecho, p_motivo,
    case when t.negocio_id is null then '{}'::jsonb else v_campos end,
    v_etapa, p_resumo
  );

  if v_tipo_etapa = 'perdida' then
    update negocio set motivo_perda = left(p_motivo, 500)
    where id = t.negocio_id and conta_id = p_conta_id;
  end if;

  if coalesce(p_retorno_dias, 0) > 0 then
    select fuso_horario into v_fuso from conta where id = p_conta_id;
    insert into atividade (
      conta_id, tipo, titulo, descricao, contato_id, negocio_id, data_vencimento, criado_por
    ) values (
      p_conta_id, 'tarefa',
      coalesce(nullif(trim(p_retorno_titulo), ''), 'Retorno da triagem do bot'),
      p_motivo, t.contato_id, t.negocio_id,
      (((now() at time zone v_fuso)::date + p_retorno_dias) + time '09:00') at time zone v_fuso,
      p_usuario_id
    )
    returning id into v_atividade;
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_sensiveis, '[]'::jsonb))
  loop
    perform bot_atendimento_guardar_sensivel(
      p_conta_id, p_usuario_id, t.conversa_id, v_item->>'tipo', v_item->>'valor', p_chave_cifra
    );
  end loop;

  return v_r || jsonb_build_object('atividadeId', v_atividade);
end;
$$;

-- Só o app (service_role) executa.
do $$
declare
  f text;
begin
  foreach f in array array[
    'bot_atendimento_contexto(text)',
    'bot_atendimento_receber(uuid, uuid, text, text, text, text, text, boolean, text, tipo_mensagem, text, text)',
    'bot_atendimento_iniciar_triagem(uuid, uuid, uuid, text, text, text, text)',
    'bot_atendimento_salvar_estado(uuid, uuid, jsonb, timestamptz)',
    'bot_atendimento_nomear_contato(uuid, uuid, uuid, text)',
    'bot_atendimento_passar_para_equipe(uuid, uuid, uuid)',
    'bot_atendimento_guardar_sensivel(uuid, uuid, uuid, text, text, text)',
    'bot_atendimento_concluir(uuid, uuid, uuid, desfecho_triagem, text, jsonb, text, text, integer, text, jsonb, text)'
  ]
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
