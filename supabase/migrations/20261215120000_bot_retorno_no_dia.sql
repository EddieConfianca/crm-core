-- Planejamento previdenciário (decisão do dono, 15/12): o lead já sai qualificado e a equipe
-- entra em contato no mesmo dia. O motor devolve retorno em 0 dias; antes, só retorno > 0 virava
-- tarefa. Agora: retorno nulo = sem tarefa; 0 = tarefa para hoje às 9h no fuso da conta (se já
-- passou, aparece em Tarefas > Hoje); > 0 = como antes. Mesma assinatura e permissões.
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

  if p_retorno_dias is not null and p_retorno_dias >= 0 then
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

revoke all on function bot_atendimento_concluir(uuid, uuid, uuid, desfecho_triagem, text, jsonb, text, text, integer, text, jsonb, text) from public, anon, authenticated;
grant execute on function bot_atendimento_concluir(uuid, uuid, uuid, desfecho_triagem, text, jsonb, text, text, integer, text, jsonb, text) to service_role;
