-- Caixa de conversas (E10, passo 6): view de leitura para a lista do app web.
-- Uma linha por conversa, com o nome do cliente, quem assumiu, a última mensagem e a triagem
-- mais recente. `security_invoker`: a view roda com as permissões de quem consulta, então as
-- policies de conversa, contato, usuario, mensagem e triagem continuam valendo (regra 1).
-- Sem migration de tabela: nada muda no schema Drizzle.

create view conversa_resumo with (security_invoker = true) as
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
  t.desfecho as triagem_desfecho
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
) t on true;

revoke all on conversa_resumo from anon, public;
grant select on conversa_resumo to authenticated;
