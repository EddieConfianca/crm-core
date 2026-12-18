-- Conversas (16/12): "reunião marcada" só quando existe reunião de verdade no atendimento.
-- Antes a lista dizia "reunião marcada" para todo lead qualificado (desfecho "reuniao").
-- Coluna nova no fim, como pede o create or replace.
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
  uc.criado_em as ultima_do_cliente_em,
  r.data_vencimento as reuniao_em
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
  select tt.id, tt.roteiro, tt.etapa_atual, tt.desfecho, tt.negocio_id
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
) uc on true
left join lateral (
  -- Reunião de verdade (Deyzi ou equipe) no atendimento da triagem: a próxima em aberto ou,
  -- sem nenhuma, a última. Só com ela a lista diz "reunião marcada".
  select a.data_vencimento
  from atividade a
  where a.negocio_id = t.negocio_id and a.tipo = 'reuniao'
  order by a.concluida, a.data_vencimento desc
  limit 1
) r on true;

revoke all on conversa_resumo from anon, public;
grant select on conversa_resumo to authenticated;
