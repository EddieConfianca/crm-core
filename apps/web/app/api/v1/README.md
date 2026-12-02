Rotas da API v1 (T6 em diante). Contrato em `docs/core/endpoints-api.md`.

- Erros sempre no formato `{ error: { code, message, details } }` (`lib/api/erros.ts`).
- Autenticação: `Authorization: Bearer <jwt>` ou cookie de sessão do Supabase. Cliente com a chave
  anon, sempre sob RLS (`lib/api/supabase.ts`); nunca service_role aqui.
- Listas paginadas: `?page=1&limit=50` (máx. 200), `?orderBy=&order=asc|desc`; resposta `{ data, meta }`.
- Ids referenciados no corpo são conferidos sob RLS: id de outra conta responde 404.
- Corpos são estritos: campo desconhecido (ex.: `contaId`) é 400.
- Auditoria, eventos `negocio.*`, status x tipo de etapa, limite de 9 etapas e bloqueio de
  referência entre contas ficam em trigger (`supabase/migrations/*_api_base.sql`), valendo também
  para quem grava direto pelo PostgREST.

Decisões de T6 fora do texto da doc:

- Telefone: `{ ddd, telefone }` ou `{ numero }` no formato do WhatsApp (`55` + DDD + número). DDD é
  obrigatório. Duplicidade (409) considera o número com e sem o 9º dígito.
- Telefones no `PATCH /contatos/:id` não entram: usar `/contatos/:id/telefones`.
- `DELETE /contatos/:id` (soft) apaga os telefones do contato para o número poder voltar como
  contato novo (o índice único não olha `deletado_em`). Ficam na auditoria.
- `ganhar` / `perder` movem para a primeira etapa do tipo (`ganha` / `perdida`), se houver; senão só
  mudam o status. Mover para etapa ganha/perdida muda o status; para etapa aberta, reabre.
- Motivo da perda em `negocio.motivo_perda` (vai no payload de `negocio.perdido`); motivo do ganho
  vira nota no negócio.
- `POST /negocios/:id/mover` aceita `ordem`, mas ignora (negócio não tem posição na etapa).
- Observação de `POST /atividades/:id/concluir` vai para o fim da descrição.
