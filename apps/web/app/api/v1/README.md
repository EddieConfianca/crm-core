Rotas da API v1 (T6 em diante). Contrato em `docs/core/endpoints-api.md`.

- Erros sempre no formato `{ error: { code, message, details } }` (`lib/api/erros.ts`).
- Autenticação: `Authorization: Bearer <jwt>` ou cookie de sessão do Supabase. Cliente com a chave
  anon, sempre sob RLS (`lib/api/supabase.ts`); nunca service_role aqui. Exceção: `/integracoes/*`
  (abaixo).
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

## Publicações (E13, 27/12)

- `GET /publicacoes?lida=&semProcesso=&q=` (q com 7+ dígitos busca no número do processo; senão no
  texto), `GET /publicacoes/contagem` (`{ novas }`), `PATCH /publicacoes/:id { lida }`,
  `POST /publicacoes/lidas { ids }`, `POST /publicacoes/:id/vincular { negocioId }` (cria o processo
  se preciso e liga todas as publicações do mesmo número).
- `GET|POST /processos/advogados`, `PATCH /processos/advogados/:id { nome?, ativo?, sincronizarAgora? }`
  (só admin altera). Publicação só é gravada pelo agendador do app (`lib/processos/sincronizar.ts`,
  função `djen_registrar`, service_role); o usuário só marca como lida e vincula.
- `GET /processos?contatoId=&negocioId=` (com `ultimaMovimentacao` e `datajudConfigurado`),
  `POST /processos { numero, negocioId?, contatoId? }` (409 se o número já existe na conta),
  `GET /processos/:id` (processo + `movimentacoes` + `publicacoes`), `PATCH /processos/:id
{ consultarAgora?, negocioId? }`. Movimentações só pelo agendador (`datajud_registrar`), uma vez
  por dia ou com "Atualizar agora"; sem `DATAJUD_CHAVE` o agendador não consulta.

## Assinatura (E9, 27/12)

- `GET /assinaturas/modelos` (os três tipos: salvo ou padrão do código, com `config` do servidor),
  `PUT /assinaturas/modelos/:tipo { nome, conteudo, exigeEscritorio }` (só dono e admin; nova versão).
- `GET /assinaturas/previa?negocioId&tipo` (texto preenchido com o CPF mascarado, campos que faltam,
  WhatsApp e e-mail do cliente). `POST /assinaturas/envelopes { negocioId, tipo, campos?, opcoes?,
enviar }`: gera o PDF (cifrado em `arquivo_assinatura`), cria o envelope e, com `enviar`, a Deyzi
  manda o link no WhatsApp; campo digitável faltando = 400 com `details`.
- `GET /assinaturas/envelopes?contatoId&negocioId`, `GET /assinaturas/envelopes/:id` (linha do
  tempo), `POST .../:id/assinar` (escritório, quando `aguardando_escritorio`; gera o PDF final e a
  `evidencia_final` pelo servidor), `POST .../:id/reenviar` (novo token; o antigo deixa de valer),
  `POST .../:id/cancelar`, `GET .../:id/pdf[?ver=1]` (assinado se houver, senão o original).
- Público, sem sessão (`/api/publico`, conta achada pelo hash do token): `GET|POST
/assinatura/:token` (passos `abrir`, `aceitar`, `enviar_codigo`, `validar_codigo`, `selfie`,
  `nome`, `assinar`; pular passo = 409; código errado = 400, 5 tentativas; reenvio a cada 45 s =
  429), `GET /assinatura/:token/pdf`, `GET|POST /verificar` (código `CJ-XXXX-XXXX` ou o PDF; diz se
  o arquivo é igual ao assinado e se a cadeia de eventos confere).

## Integrações (T7): `/integracoes/atendimento/*`

Chamadas pelo n8n. Contrato em `docs/alinhamento.md` ("Rotas de integração").

- Autenticação por chave de API da conta: `Authorization: Bearer crm_<43 caracteres>`
  (`lib/api/integracao.ts`). O banco guarda só `prefixo` (8 primeiros caracteres) e o sha256
  (`lib/api/chave-api.ts`). Exige: chave não revogada, escopo `atendimento`, módulo `atendimento`
  ativo em `conta_modulo` e `usuario_sistema_id` (o "Bot") ativo na mesma conta.
  Chave desconhecida ou revogada: 401 com a mesma mensagem. Sem escopo, módulo ou Bot: 403.
  `ultimo_uso_em` é gravado no máximo uma vez por minuto.
- Cliente service_role (`lib/api/supabase-servico.ts`), só nestas rotas. `conta_id` vem sempre da
  chave; corpos estritos (`contaId` no corpo é 400). Leituras filtram `conta_id` à mão.
- Gravações pelas funções `integracao_atendimento_*` (`supabase/migrations/*_integracao_atendimento.sql`):
  uma transação por requisição e autoria do Bot. A função põe o id do Bot em `request.jwt.claims`
  só na transação; `auth.uid()` devolve o Bot e o trigger `auditar()` registra o autor.
- Erros das funções: `CRM03` validação de campo (400), `CRM04` não encontrado (404), `CRM05`
  conflito (409), além de `CRM01`/`CRM02` do core.

| Método | Rota                       | Observações                                                                                                                                                                                                              |
| ------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/contato?numero=`         | `{ existe, contato: { id, nome }, conversa: { id, status } }`; com e sem o 9º dígito                                                                                                                                     |
| POST   | `/conversas`               | `{ numero, instancia, nome?, roteiro, versaoRegras, etapaAtual, servicoId? }` → 201 com os ids. Negócio na 1ª etapa do pipeline padrão. Número já cadastrado: 409 com `details: [{ field: 'contatoId', message: <id> }]` |
| POST   | `/conversas/:id/mensagens` | `{ autor, tipo?, conteudo?, midiaCaminho?, idExterno? }` → 201 `{ id, criada: true }`; mesmo `idExterno`: 200 `{ id, criada: false }`                                                                                    |
| PATCH  | `/triagens/:id`            | `{ etapaAtual?, campos?, tentativasInvalidas? }`; `campos` é mesclado. Triagem concluída: 409                                                                                                                            |
| POST   | `/triagens/:id/concluir`   | `{ desfecho: reuniao\|desqualificado\|humano, motivo?, campos?, etapaId?, resumo? }`                                                                                                                                     |
| POST   | `/consentimentos`          | `{ conversaId, finalidade, versaoTexto, aceitoEm }` → 201 `{ id }`                                                                                                                                                       |

Decisões de T7 fora do texto da doc:

- Escopo da chave: `atendimento` (não `atendimento:escrever`).
- `concluir`: `campos` é `{ nome_interno: valor }` dos campos personalizados de negócio, validado
  pelo tipo (número, booleano, data `AAAA-MM-DD`, seleção dentro das opções). `etapaId` é a etapa
  de destino (o fluxo do n8n escolhe); sem ela o negócio não se move. `resumo` vira nota.
  Grava evento `triagem.concluida` e soma em `uso_diario`. Desfecho `humano` passa a conversa
  para `humano`.
- Chaves sensíveis (cpf, rg, cid, diagnóstico, laudo, doença, saúde) em `campos` são recusadas
  (400): esses dados vão para `dado_sensivel`, cifrados.
- Mensagem do cliente soma `mensagens_recebidas` em `uso_diario`. `mensagem` não é auditada (o
  histórico já é o registro); `conversa`, `triagem`, `consentimento` e `valor_campo_personalizado`
  passaram a ser.
- Chave sem `usuario_sistema_id`: 403 (o Bot não é criado na hora; vem do seed da conta, T8).
- Criação e revogação de chaves (tela/rota de admin) ficam para depois; `gerarChaveApi()` já existe.
- `POST /atendimento/conversas/:id/assumir` (usuário logado) não faz parte de T7.

## Sessão do app web (E10)

- `POST /auth/login` `{ email, senha }` → 200 `{ ok: true }` e cookie de sessão do Supabase
  (httpOnly, `SameSite=Lax`, `Secure` quando `x-forwarded-proto` é `https`). Senha errada: 401.
  Rota pública; o token nunca vai no corpo.
- `POST /auth/logout` → 204, revoga a sessão no Auth e apaga os cookies.
- `middleware.ts` renova o token vencido (páginas e chamadas da API com cookie) e manda as páginas
  sem sessão para `/entrar?para=<caminho>`.

## Caixa de conversas (E10): `/atendimento/conversas/*`

Usuário logado, sob RLS (não é rota de integração). Exige o módulo `atendimento` ativo em
`conta_modulo` (senão 403).

- `GET /atendimento/conversas` — `?status=bot|humano|encerrada`, `?assumida=true|false`,
  `?contatoId=`, `?busca=` (nome do cliente), paginação; ordem padrão `ultimaEm desc`. Lê a view
  `conversa_resumo` (security_invoker): cada linha traz `contatoNome`, `assumidaPorNome`, a última
  mensagem (`ultimaConteudo`, `ultimaTipo`, `ultimaAutor`, `ultimaEm`) e a triagem mais recente
  (`triagemRoteiro`, `triagemEtapa`, `triagemDesfecho`).
- `GET /atendimento/conversas/:id` — o mesmo resumo + `triagem` (com `campos` e `servico`) e
  `consentimento` mais recentes.
- `GET /atendimento/conversas/:id/mensagens` — paginada, da mais nova para a mais antiga.
- `POST /atendimento/conversas/:id/assumir` — `status = humano`, `assumidaPor` = quem chamou.
  Já assumida por quem chamou: 200 sem mudar. Por outra pessoa ou encerrada: 409 `CONFLITO`.
  Conversa de outra conta: 404.

## Conta (E10): `/conta`

- `GET /conta` → `{ id, nome, slug, plano, fusoHorario, criadoEm }`, para qualquer papel.
- `PATCH /conta` `{ nome?, fusoHorario? }` → só o dono (403 para admin e membro; a policy
  `update_conta` também barra). Fuso validado pelo `Intl` (ex.: `America/Manaus`). Slug e plano não
  mudam por aqui. Auditoria pelo trigger `trg_conta_auditoria`.
