-- Instagram e Facebook (Messenger) no Atendimento (E8, 16/12). A mesma Deyzi faz a triagem nas
-- três redes e a equipe responde pelo CRM. Mesmas regras do bot do WhatsApp
-- (20261209180000_bot_whatsapp.sql): o app chama com service_role, a conta vem do canal
-- configurado no servidor (nunca do corpo do webhook) e o autor é o usuário de sistema "Bot".

-- 1. Cada canal com o seu identificador: número no WhatsApp, id da pessoa na rede (PSID ou
--    IGSID) no Instagram e no Facebook.
alter table conversa add constraint conversa_identificador_por_canal check (
  (canal = 'whatsapp' and numero_whatsapp is not null)
  or (canal <> 'whatsapp' and id_rede is not null)
);

-- 2. Lista de Conversas com o canal (colunas novas no fim, como pede o create or replace).
create or replace view conversa_resumo with (security_invoker = true) as
select
  c.id,
  c.conta_id,
  c.contato_id,
  c.numero_whatsapp,
  c.status,
  c.assumida_por,
  c.assumida_em,
  c.encerrada_em,
  c.criado_em,
  c.atualizado_em,
  ct.nome as contato_nome,
  u.nome as assumida_por_nome,
  m.conteudo as ultima_conteudo,
  m.tipo as ultima_tipo,
  m.autor as ultima_autor,
  coalesce(m.criado_em, c.criado_em) as ultima_em,
  t.id as triagem_id,
  t.roteiro as triagem_roteiro,
  t.etapa_atual as triagem_etapa,
  t.desfecho as triagem_desfecho,
  c.canal,
  c.id_rede,
  uc.criado_em as ultima_do_cliente_em
from conversa c
join contato ct on ct.id = c.contato_id
left join usuario u on u.id = c.assumida_por
left join lateral (
  select mm.conteudo, mm.tipo, mm.autor, mm.criado_em
  from mensagem mm
  where mm.conversa_id = c.id
  order by mm.criado_em desc
  limit 1
) m on true
left join lateral (
  select tt.id, tt.roteiro, tt.etapa_atual, tt.desfecho
  from triagem tt
  where tt.conversa_id = c.id
  order by tt.criado_em desc
  limit 1
) t on true
left join lateral (
  -- Janela de resposta do Instagram e do Messenger: conta da última mensagem do cliente.
  select mc.criado_em
  from mensagem mc
  where mc.conversa_id = c.id and mc.autor = 'cliente'
  order by mc.criado_em desc
  limit 1
) uc on true;

revoke all on conversa_resumo from anon, public;
grant select on conversa_resumo to authenticated;

-- 3. Mensagem que chegou pelo Instagram ou pelo Facebook: acha ou cria contato (sem telefone)
--    e conversa, e grava a mensagem. Mesma lógica de bot_atendimento_receber.
create or replace function bot_atendimento_receber_rede(
  p_conta_id uuid,
  p_usuario_id uuid,
  p_canal canal_conversa,
  p_conta_rede text,      -- id da Página ou da conta do Instagram que recebeu
  p_id_rede text,         -- id da pessoa (PSID ou IGSID)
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
  v_nova boolean := false;
  v_msg jsonb;
begin
  perform definir_autor_integracao(p_conta_id, p_usuario_id);

  if p_canal = 'whatsapp' then
    raise exception 'Use bot_atendimento_receber para o WhatsApp.' using errcode = 'CRM03', detail = 'canal';
  end if;
  if coalesce(p_id_rede, '') = '' or coalesce(p_conta_rede, '') = '' then
    raise exception 'Mensagem sem remetente.' using errcode = 'CRM03', detail = 'idRede';
  end if;
  if coalesce(p_id_externo, '') = '' then
    raise exception 'Mensagem sem id.' using errcode = 'CRM03', detail = 'idExterno';
  end if;

  -- Duas mensagens da mesma pessoa ao mesmo tempo não abrem duas conversas.
  perform pg_advisory_xact_lock(
    hashtextextended(p_conta_id::text || ':' || p_canal::text || ':' || p_id_rede, 0)
  );

  select * into v_conversa
  from conversa
  where conta_id = p_conta_id and canal = p_canal and id_rede = p_id_rede;

  if not found then
    insert into contato (conta_id, nome, origem, origem_detalhe, criado_por)
    values (
      p_conta_id,
      coalesce(nullif(trim(coalesce(p_nome, '')), ''),
        case p_canal when 'instagram' then 'Contato do Instagram' else 'Contato do Facebook' end),
      p_canal::text::origem_contato,
      nullif(left(trim(coalesce(p_origem_detalhe, '')), 200), ''),
      p_usuario_id
    )
    returning id into v_contato;

    insert into conversa (conta_id, contato_id, canal, id_rede, instancia, status)
    values (
      p_conta_id, v_contato, p_canal, p_id_rede, p_conta_rede,
      case when p_bot_ativo then 'bot' else 'humano' end::status_conversa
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
    'contatoNovo', v_nova,
    'mensagemId', v_msg->>'id',
    'mensagemNova', (v_msg->>'criada')::boolean
  );
end;
$$;

revoke all on function bot_atendimento_receber_rede(uuid, uuid, canal_conversa, text, text, text, boolean, text, tipo_mensagem, text, text) from public, anon, authenticated;
grant execute on function bot_atendimento_receber_rede(uuid, uuid, canal_conversa, text, text, text, boolean, text, tipo_mensagem, text, text) to service_role;
