# Log de desenvolvimento — CRM Core

Log único do projeto. Montado a partir do `git log` e dos corpos dos PRs #1 a #14. Datas no
horário de Brasília (a API do GitHub registra em UTC; merges depois das 21h aparecem no dia
seguinte por lá).

**Regra fixa (CLAUDE.md):** todo PR atualiza este arquivo no mesmo PR — entrada no registro
cronológico, épico, tabela de marcos e índice de decisões quando houver. O CI falha se um PR
alterar código sem tocar neste arquivo.

## 1. Onde estamos

O planejamento (docs do core, alinhamento, roteiros) e a fundação do CRM estão prontos: monorepo
pnpm com CI, schema Drizzle do core com RLS em todas as tabelas e testes de isolamento, módulos
Atendimento/Assinatura/Plataforma no banco, API v1 sob RLS, rotas de integração do Atendimento
com chave de API e autoria do Bot, seed idempotente da conta mestre ColaresJur e o motor de
regras de triagem (maternidade e BPC) com as decisões do advogado de 01/12 e 02/12 (M6a e lacuna
B, PR #12, `VERSAO_REGRAS` 0.4.0). A demo estática da triagem está no ar na Vercel (exceção só
para ela), já virou conversa só de texto e traz os passos M7a a M7c. Falta todo o lado de produção: servidor Oracle
(Supabase, app, n8n, Evolution), o bot de verdade no WhatsApp, a assinatura digital e as
automações e telas. As telas começaram pela UI base (PR #14): componentes shadcn/ui, tema sálvia
com variante de vidro e a vitrine `/dev/componentes`.

| Data | Marco | Status | PRs |
| --- | --- | --- | --- |
| 30/11 | Repositório criado com docs do core, alinhamento, roteiros e CLAUDE.md | feito | — |
| 01/12 | Monorepo pnpm com CI (lint, regras, banco) | feito | #1 |
| 01/12 | Schema do core no Drizzle com ajustes do alinhamento | feito | #2 |
| 01/12 | RLS em todas as tabelas, papéis e signup testados | feito | #4 |
| 01/12 | Motor de triagem com decisões do advogado de 01/12 | feito | #3 |
| 02/12 | Módulos Atendimento, Assinatura e Plataforma no banco | feito | #5 |
| 02/12 | API v1 base sob RLS, com auditoria e eventos | feito | #6 |
| 02/12 | Rotas de integração do Atendimento com chave de API e Bot | feito | #7 |
| 02/12 | Conta mestre ColaresJur configurável por seed | feito | #9 |
| 02/12 | Demo da triagem publicada para revisão do advogado | feito | #8 |
| 02/12 | Demo como conversa só de texto, respostas naturais | feito | #10, #11 |
| 02/12 | Decisões de 02/12: M6a (`nenhuma` → desqualificado) e lacuna B (passos M7a a M7c) no motor e na demo | feito | #12 |
| 02/12 | Log de desenvolvimento e regra de atualização no CI | feito | #13 |
| 03/12 | UI base: shadcn/ui, tema sálvia, vidro e `/dev/componentes` | feito | #14 |
| 03/12 | Log corrigido: status dos PRs #12 a #14 | feito | #15 |
| — | Servidor Oracle com Docker (Supabase, app, n8n, Evolution, backup) | pendente | — |
| — | Bot no ar no WhatsApp da conta mestre | pendente | — |
| — | Assinatura digital ponta a ponta | pendente | — |
| — | Telas do CRM (contatos, pipeline, atividades, conversas) e automações | pendente | — |

## 2. Épicos

### E0 — Planejamento e alinhamento

- **Objetivo:** definir produto, schema, policies, API e roteiros antes de escrever código.
- **Status:** feito (30/11).
- **PRs:** nenhum; commits diretos na `main`.
- **Entregas:**
  - Repositório criado em 30/11 com `CLAUDE.md` (stack, regras que não se quebram, comandos).
  - `docs/core/`: tese de produto, feature list, schema Drizzle, policies RLS, migrations e seed, endpoints da API.
  - `docs/modulos/`: rascunho do schema dos módulos.
  - `docs/alinhamento.md`: ajustes do core para a automação, hospedagem no Oracle (Vercel Hobby fora por ser uso não comercial), WhatsApp oficial para clientes, limite do Groq.
  - `docs/roteiros.md`: roteiros de triagem do escritório (maternidade, BPC, aposentadoria) e pontos a validar.
  - `docs/primeiras-tarefas.md`: prompts das tarefas T1 a T8.

### E1 — Fundação do CRM

- **Objetivo:** monorepo, schema do core e isolamento multi-tenant testado.
- **Status:** feito.
- **PRs:** #1 (T1), #2 (T2), #4 (T3).
- **Entregas:**
  - T1: pnpm 10, Node 22, ESLint 9 + Prettier, `packages/regras`, `packages/db`, `apps/web` (Next 15, standalone para Docker), Supabase CLI fixado, CI com jobs `lint`, `regras` e `db`.
  - T2: 25 tabelas e enums do core, plano `interno`, `responsavel_id` em negócio e contato, `chave_api` no core, índices recomendados.
  - T3: funções `auth_*`, triggers de `updated_at`, `proteger_campos_usuario`, RLS e policies em todas as tabelas, trigger de signup, 292 testes de RLS/papéis/signup/PostgREST.

### E2 — Motor de triagem

- **Objetivo:** regras jurídicas como código puro em `packages/regras`, com teste para cada caso dos roteiros.
- **Status:** feito para as decisões de 01/12 e 02/12.
- **PRs:** #3 (T4), #12.
- **Entregas:**
  - `periodoDeGraca`, `rendaPorPessoa`, `desfechoMaternidade`, `desfechoBpc`, `estimarDataParto`, `tamanhoGrupoFamiliar`; datas ISO, dinheiro em centavos, sem relógio nem I/O.
  - Decisões do advogado de 01/12 (pontos 1 a 14, lacunas A e B, B2a) aplicadas; `docs/roteiros.md` com coluna "Decisão (01/12)". 137 testes.
  - #12: M6a = `nenhuma` vira desqualificado (`sem_qualidade_segurada`), tag `m6a_nenhuma` removida; lacuna B no ramo filho já nascido passa pelos passos M7a a M7c (desqualificado `licenca_ja_recebida`, reunião com tag `licenca_nao_paga` ou análise do período de graça com a data do M7c), tag `demissao_apos_fato_gerador` removida; ramo gestante segue para humano com motivo `demissao_apos_fato_gerador`. `VERSAO_REGRAS` 0.4.0, 149 testes.

### E3 — Módulos Atendimento, Assinatura e Plataforma

- **Objetivo:** tabelas dos módulos com RLS, sem o core conhecer o bot.
- **Status:** feito (banco); rotas e telas dos módulos seguem em E8, E9 e E10.
- **PRs:** #5 (T5).
- **Entregas:** schema em `schema/modulos/`, RLS nas 15 tabelas novas, evidências somente inserção (`bloquear_alteracao`), roteiro publicado imutável, `uso_diario` e `consentimento` restritos, `buscar_contato_por_numero` só para `service_role`. 559 testes no banco.

### E4 — API e integração

- **Objetivo:** API v1 do core sob RLS e rotas de integração do n8n com chave de API.
- **Status:** feito para o escopo de T6 e T7.
- **PRs:** #6 (T6), #7 (T7).
- **Entregas:**
  - T6: rotas de auth/me, contatos, telefones, serviços, pipelines, etapas, negócios, atividades e notas; erro único; paginação; telefone com/sem 9º dígito; auditoria e eventos por trigger; limite de 9 etapas (`CRM01`); bloqueio de referência entre contas (`CRM02`); `pnpm test:api` no CI.
  - T7: middleware de chave de API (`crm_` + sha256), `conta_id` sempre da chave, funções `integracao_atendimento_*` com o Bot como autor da auditoria, rotas de contato, conversas, mensagens (idempotentes), triagens e consentimentos; testes de isolamento.

### E5 — Conta mestre

- **Objetivo:** configurar a ColaresJur (plano `interno`) de forma repetível e sem dado real no repo.
- **Status:** feito.
- **PRs:** #9 (T8).
- **Entregas:** `pnpm db:seed:colaresjur` idempotente e aditivo: label `Benefício`, 5 serviços, pipelines Comercial e Operação, 11 campos personalizados, usuário de sistema Bot, módulos ativos, canal de WhatsApp e chave do n8n opcionais. 25 testes.

### E6 — Demo da triagem

- **Objetivo:** o advogado-chefe revisar perguntas, textos e desfechos antes do bot ir ao ar.
- **Status:** no ar com as decisões de 02/12 (#12); textos ainda provisórios; novo deploy manual na Vercel a cargo do PO.
- **PRs:** #8, #10, #11, #12.
- **Entregas:**
  - #8: SPA Vite + React em `apps/demo-triagem`, motor real decide tudo, painel "O que o CRM receberia", sem backend nem dados.
  - **Deploy manual na Vercel** pelo CLI, como exceção única registrada no `CLAUDE.md` e no README do app; produto continua proibido na Vercel.
  - #10: conversa só de texto (feedback do advogado-chefe), escolhas numeradas, datas e valores livres, B1 em sequência, visual de conversa de celular.
  - #11: respostas naturais no sim/não, "mora mais alguém" com descrição livre, "não entendi" reformulado sem repetição. 148 testes.
  - #12: mensagem nova para `sem_qualidade_segurada` (guia facultativa antes do próximo parto); passos M7a a M7c com mensagens finais novas e reformulação sem repetir no M7c. 160 testes.

### E7 — Infra Oracle

- **Objetivo:** servidor Oracle com Docker rodando Supabase auto-hospedado, app, n8n e Evolution, com backup e janela de atualização.
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** compose de produção, imagem `standalone` do `apps/web`, backup, deploy; opcionalmente servir `apps/demo-triagem/dist` via nginx no lugar da Vercel.

### E8 — Bot no ar

- **Objetivo:** bot de triagem no WhatsApp da conta mestre.
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** orquestrador de conversa (estado e roteamento pelo motor de regras), IA Groq só como apoio para extrair dados (nunca decide desfecho), fluxos no n8n chamando `/api/v1/integracoes/atendimento/*`, Evolution conectada (não oficial só na conta mestre), aviso LGPD (ponto 15) e textos aprovados.

### E9 — Assinatura digital

- **Objetivo:** envelopes, link de uso único, código por WhatsApp e evidência final.
- **Status:** pendente (tabelas prontas em E3).
- **PRs:** —
- **Entregas previstas:** rotas `/a/:token`, `/a/:token/codigo`, `/a/:token/assinar`, geração de evidência, guarda de 5 anos.

### E10 — Telas

- **Objetivo:** as telas do CRM (contatos, pipeline, atividades, conversas, campos personalizados, chaves de API) e o motor de automações.
- **Status:** em andamento — UI base feita (#14); telas e automações pendentes.
- **PRs:** #14.
- **Entregas:**
  - #14 (UI base): 19 componentes shadcn/ui (new-york-v4) em `apps/web/components/ui`; tema sálvia nas variáveis do shadcn (`apps/web/app/globals.css`), Inter auto-hospedada, raio 12px; utilitário `.glass` e variante `glass` em `Card`, `SheetContent` e `BarraLateral`; vitrine `/dev/componentes` (só fora de produção).
- **Entregas previstas:** telas de contatos, pipeline, atividades, conversas, campos personalizados e chaves de API; motor de automações (a seed da conta mestre já deixou de fora por isso); assumir conversa (`POST /atendimento/conversas/:id/assumir`).

## 3. Registro cronológico

### 30/11 — Repositório criado (E0)

- **O que mudou:** commits diretos na `main`: `CLAUDE.md`, `docs/primeiras-tarefas.md`, rascunho do schema dos módulos, `docs/core/`, `docs/alinhamento.md` e `docs/roteiros.md`.
- **Decisões:** Supabase auto-hospedado no Oracle (Vercel fora); WhatsApp oficial para clientes pagantes; IA só extrai dados.
- **Pendências:** roteiros com 15 pontos e lacunas para o advogado validar.

### 01/12 — PR #1: T1 esqueleto do monorepo (E1)

- **O que mudou:** raiz pnpm, ESLint/Prettier, `packages/regras`, `packages/db`, `supabase/`, `apps/web`, CI com três jobs.
- **Decisões:** `drizzle.config.ts` grava em `supabase/migrations` com prefixo `supabase` (opção A); TypeScript 5.9 e ESLint 9 fixados; `output: 'standalone'` para Docker.
- **Pendências:** nenhum componente shadcn ainda.

### 01/12 — PR #2: T2 schema do core (E1)

- **O que mudou:** 25 tabelas e enums do core, plano `interno`, `responsavel_id`, `chave_api`, índices, migration `20261202005358_schema_core.sql`.
- **Decisões:** `etapa` sem `conta_id` (isolamento via pipeline).
- **Pendências:** tabelas sem RLS até T3 (não fazer deploy entre T2 e T3) — resolvido no #4.

### 01/12 — PR #4: T3 funções, policies e testes de RLS (E1)

- **O que mudou:** funções `auth_*`, triggers, RLS e policies em todas as tabelas, trigger de signup, 292 testes.
- **Decisões:** `proteger_campos_usuario` (ninguém se promove a dono); policies de `chave_api` trazidas de `docs/modulos`; slug do signup sem acento e sem sufixo acumulado.
- **Pendências:** **signup com convite** (hoje todo signup cria conta nova; aceitação vai para Edge Function com `service_role`); dono pode trocar o próprio `plano` (proteger por trigger ou só `service_role`); FKs entre contas (resolvido no #6 com `CRM02`).

### 01/12 — PR #3: T4 motor de regras de triagem (E2)

- **O que mudou:** `packages/regras` 0.2.0 com as funções do motor e 137 testes; `docs/roteiros.md` atualizado.
- **Decisões:** advogado em 01/12 — pontos 1 a 14, lacuna A (M5a), lacuna B (demissão no dia do fato gerador ou depois → humano), B2a (renda por partes).
- **Pendências:** **aviso LGPD (ponto 15)** antes de pedir documentos, fora do motor.

### 02/12 — PR #5: T5 módulos no banco (E3)

- **O que mudou:** schema dos módulos, migration `20261202022641_modulos.sql`, policies e triggers em `20261202023000_modulos_policies.sql`, 559 testes.
- **Decisões (PO):** `uso_diario` só escrito por `service_role`; `consentimento` sem update/delete; evidências imutáveis até para `postgres`; conta com evidência não pode ser apagada.
- **Pendências:** **exclusão de conta por anonimização**, mantendo evidências até `guardar_ate`.

### 02/12 — PR #6: T6 API base (E4)

- **O que mudou:** rotas `/api/v1` do core, infra de erro/validação/paginação/telefone, `negocio.motivo_perda`, auditoria e eventos por trigger, testes de integração da API no CI.
- **Decisões:** `ganhar`/`perder` vão para a 1ª etapa do tipo; `DELETE` de contato apaga telefones; DDD obrigatório; `mover` ignora `ordem`; referência entre contas bloqueada no banco (`CRM02`).
- **Pendências:** whatsapp-link, registro rápido, campos personalizados, CRUD de empresas, eventos `contato.*`/`atividade.*`.

### 02/12 — PR #7: T7 rotas de integração do Atendimento (E4)

- **O que mudou:** middleware de chave de API, funções `integracao_atendimento_*`, rotas `/api/v1/integracoes/atendimento/*`, correção de deadlock nos testes do banco.
- **Decisões:** escopo `atendimento`; etapa inicial = 1ª do pipeline padrão; `etapaId` opcional no `concluir`; contato existente = 409; chave sem Bot = 403; `mensagem` sem auditoria; chaves de dado sensível recusadas em `campos`.
- **Pendências:** `assumir` conversa, tela de chaves de API.

### 02/12 — PR #8: demo estática da triagem (E6)

- **O que mudou:** `apps/demo-triagem` (Vite + React), `vercel.json`, demo no CI (test e build), prints.
- **Decisões:** Vercel só para esta demo, como exceção registrada no `CLAUDE.md`; deploy manual pelo CLI; textos marcados como provisórios.
- **Pendências:** **textos das mensagens** aguardam aprovação do advogado; ligar Deployment Protection; **token Vercel**: deploy segue manual pelo CLI, definir se cria token dedicado (segredo do GitHub, nunca no repo) para deploy automático ou mantém manual.

### 02/12 — PR #9: T8 seed da conta mestre (E5)

- **O que mudou:** `pnpm db:seed:colaresjur` com config em `packages/db/seed/colaresjur/config.ts` e 25 testes.
- **Decisões:** seed aditivo (não apaga nem renomeia o que a conta mudou); triagem pelo bot é a 1ª etapa do Comercial; e-mail e WhatsApp só do ambiente.
- **Pendências:** automações; tela/rotas de campos personalizados.

### 02/12 — PR #10: demo como conversa só de texto (E6)

- **O que mudou:** demo refeita sem botões, interpretadores de texto livre, B1 em sequência, visual de conversa, painel atrás de botão. 113 testes.
- **Decisões (advogado-chefe, aprovadas):** menor tutelado não é perguntado; padrasto/madrasta é sim/não e conta 1; "mora mais alguém" registra um `outro` fora da conta; data só com mês vira dia 1 com aviso.
- **Pendências:** advogado revisar B2 incluindo Bolsa Família e as validações de entrada; novo deploy manual na Vercel.

### 02/12 — PR #11: respostas naturais na demo (E6)

- **O que mudou:** sim/não com respostas naturais, "mora mais alguém" com descrição livre (vai para anotações), "não entendi" reformulado com opções numeradas. 148 testes.
- **Decisões:** verbos como *tem*/*recebe*/*mora* só contam como sim sem números no texto.
- **Pendências:** textos ainda provisórios.

### 02/12 — PR #12: decisões de 02/12, M6a e lacuna B (E2, E6)

- **O que mudou:** `desfechoMaternidade` com motivo `sem_qualidade_segurada` (tag `m6a_nenhuma` removida); passos M7a a M7c no ramo filho já nascido (tag `demissao_apos_fato_gerador` removida); `VERSAO_REGRAS` 0.4.0; `docs/roteiros.md`; perguntas e mensagens novas na demo (texto provisório). 149 testes no motor, 160 na demo.
- **Decisões:** advogado-chefe em 02/12 — M6a = `nenhuma` → desqualificado; lacuna B: saída no dia do nascimento ou depois → M7a (carteira no nascimento?) → M7b (licença recebida? sim desqualifica `licenca_ja_recebida`, não vai para reunião com `licenca_nao_paga`) ou M7c (data da saída do último emprego antes do nascimento → período de graça). Ramo gestante continua indo para humano.
- **Pendências:** textos da demo aguardam aprovação; novo deploy manual na Vercel. Mesclado antes do #13, por isso a entrada definitiva entrou só no #15.

### 02/12 — PR #13: log de desenvolvimento (E0)

- **O que mudou:** este arquivo; regra no `CLAUDE.md`; job `log` no CI.
- **Decisões:** todo PR que altera código atualiza este log no mesmo PR; o CI considera "código" qualquer arquivo fora de `docs/` que não seja `.md`.
- **Pendências:** —

### 03/12 — PR #14: UI base (E10)

- **O que mudou:** componentes button, input, label, textarea, card, badge, tabs, dropdown-menu, dialog, sheet, avatar, scroll-area, table, tooltip, sonner, form, select, separator e skeleton em `apps/web/components/ui`, copiados do repositório oficial `shadcn-ui/ui` (`apps/v4/registry/new-york-v4/ui`) porque `ui.shadcn.com` está bloqueado no ambiente do Claude Code; dependências `radix-ui`, `sonner`, `next-themes`, `react-hook-form`, `@hookform/resolvers` e `@fontsource-variable/inter`. Tema: primary `#3d6b5e`, hover `#2f5449` (`--primary-hover`), accent `#e7f0ec`, background `#f3f4f7`, foreground `#0f172a`, muted-foreground `#475569`, border `rgba(15,23,42,0.08)`, raio 12px; modo escuro ajustado para sálvia. Utilitário `.glass` (branco 72%, `blur(18px) saturate(140%)`, borda branca 85%, sombra suave); `Card` e `SheetContent` ganham a prop opcional `variant` (`default` | `glass`); `BarraLateral` nova em `components/app`. `Toaster` e `TooltipProvider` no layout raiz. Vitrine `/dev/componentes` com fundo cinza e borrões sálvia e areia.
- **Decisões:**
  - API dos componentes shadcn mantida; só mudanças de estilo (campos com fundo `--field` quase opaco, hover do primary pela cor própria, outline/abas/diálogo sem o cinza do fundo) e a prop opcional `variant` em `Card` e `SheetContent`.
  - Vidro só em superfícies (cartão, sheet, barra lateral); campos, cartões internos e balões ficam quase opacos (`--field`, branco 94%) para manter contraste AA. Borda de campo (`--input`) um pouco mais forte que a borda geral.
  - Inter servida pelo próprio app (`@fontsource-variable/inter`), sem chamada ao Google Fonts — combina com o servidor Oracle e evita repassar IP do usuário a terceiros.
  - `/dev/componentes` responde 404 em produção.
  - **Penpot não entra no projeto:** é ferramenta de design externa; quem quiser usar, usa a versão na nuvem (penpot.app). Nada de Penpot no servidor Oracle nem no repo.
- **Pendências:** telas reais do CRM; dark mode sem seletor ainda (`next-themes` instalado só porque o `Toaster` do shadcn usa).

### 03/12 — PR #15: log corrigido (E0)

- **O que mudou:** status do #12 (mesclado em 02/12, com a lacuna B nos passos M7a a M7c e `VERSAO_REGRAS` 0.4.0); datas do #13 (02/12) e #14 (03/12) no horário de Brasília; marco "Lacuna B refletida na demo" removido (entregue no #12); E2 e E6 atualizados; índice de decisões com a lacuna B de 02/12.
- **Decisões:** —
- **Pendências:** —

## 4. Índice de decisões

| Data | Decisão | Quem decidiu | Onde está no código |
| --- | --- | --- | --- |
| 30/11 | Supabase auto-hospedado no Oracle; Vercel fora do produto | PO | `docs/alinhamento.md` (Hospedagem), `CLAUDE.md` |
| 30/11 | WhatsApp não oficial só na conta mestre; clientes via API oficial | PO | `docs/alinhamento.md` |
| 30/11 | IA do bot só extrai dados; nunca decide desfecho | PO | `CLAUDE.md` (regra 5), `packages/regras` |
| 01/12 | Migrations do Drizzle em `supabase/migrations` (opção A) | PO | `packages/db/drizzle.config.ts` |
| 01/12 | `etapa` sem `conta_id`, isolada via pipeline | Doc do core | `packages/db/schema/`, `supabase/migrations/20261202010200_policies.sql` |
| 01/12 | Ninguém se promove a dono; só dono mexe em dono | PO (desvio aprovado) | `supabase/migrations/20261202010100_triggers.sql` |
| 01/12 | Slug do signup sem acento e com sufixo sobre a base | PO (desvio aprovado) | `supabase/migrations/20261202010300_signup_trigger.sql` |
| 01/12 | Gestante ainda empregada → `orientar_empresa` (ponto 1) | Advogado | `packages/regras` (`desfechoMaternidade`) |
| 01/12 | M2 sem data → M2a com data estimada e tag `reabordar_data_estimada`; M4 sem data → humano (ponto 2) | Advogado | `packages/regras` (`desfechoMaternidade`, `estimarDataParto`) |
| 01/12 | M6 = já trabalhou de carteira + data da demissão; PG com nascimento (ponto 3) | Advogado | `packages/regras` (`desfechoMaternidade`) |
| 01/12 | Filho > 5 anos, trabalho sem registro, ainda empregada, fora da PG → desqualificado (pontos 5, 6, 7, 10) | Advogado | `packages/regras` |
| 01/12 | Perda da qualidade no dia 16 do 2º mês após o prazo (ponto 8) | Advogado | `packages/regras` (`periodoDeGraca`) |
| 01/12 | Bolsa Família entra na renda; B3 antes do desfecho de renda (ponto 11) | Advogado | `packages/regras` (`desfechoBpc`) |
| 01/12 | B1 guiado; padrasto/madrasta só na falta de um dos pais (ponto 12) | Advogado | `packages/regras` (`tamanhoGrupoFamiliar`) |
| 01/12 | Limite de renda = 1/4 exato do salário mínimo por parâmetro (ponto 13) | Advogado | `packages/regras` (`rendaPorPessoa`) |
| 01/12 | Sem laudo → desqualificado com retorno em 60 dias (ponto 14) | Advogado | `packages/regras` (`desfechoBpc`) |
| 01/12 | Lacuna A: M5a data de nascimento | Advogado | `packages/regras` (`desfechoMaternidade`) |
| 01/12 | Lacuna B: demissão no dia do fato gerador ou depois → humano, tag `demissao_apos_fato_gerador` (ramo filho nascido substituído em 02/12) | Advogado | `packages/regras` (`desfechoMaternidade`) |
| 01/12 | B2a: renda por partes; sem estimativa → humano, tag `renda_desconhecida` | Advogado | `packages/regras` (`desfechoBpc`) |
| 02/12 | `uso_diario` só escrito por `service_role`; `consentimento` sem update/delete | PO | `supabase/migrations/20261202023000_modulos_policies.sql` |
| 02/12 | Evidências e roteiro publicado imutáveis até para `postgres` | PO / `CLAUDE.md` regra 7 | `supabase/migrations/20261202023000_modulos_policies.sql` |
| 02/12 | `ganhar`/`perder` movem para 1ª etapa do tipo; referência entre contas bloqueada (`CRM02`) | PO | `apps/web/app/api/v1/README.md`, migration `*_api_base.sql` |
| 02/12 | Integração: escopo `atendimento`, etapa inicial = 1ª do padrão, contato existente = 409, Bot como autor | PO | `apps/web/lib/api/integracao.ts`, `supabase/migrations/20261202150000_integracao_atendimento.sql` |
| 02/12 | Seed da conta mestre aditivo e idempotente | PO | `packages/db/seed/colaresjur/` |
| 02/12 | Vercel só para `apps/demo-triagem`, deploy manual | PO | `CLAUDE.md`, `apps/demo-triagem/README.md`, `apps/demo-triagem/vercel.json` |
| 02/12 | Demo só texto; menor tutelado fora; padrasto sim/não; "mora mais alguém" = `outro`; mês sem dia vira dia 1 | Advogado-chefe | `apps/demo-triagem/src/conversa.ts`, `src/interpretar.ts` |
| 02/12 | M6a = `nenhuma` → desqualificado `sem_qualidade_segurada` | Advogado-chefe | `packages/regras` (`desfechoMaternidade`) |
| 02/12 | Lacuna B, filho já nascido: M7a a M7c (`licenca_ja_recebida`, `licenca_nao_paga`, PG com data do M7c); gestante segue para humano sem tag | Advogado-chefe | `packages/regras` (`desfechoMaternidade`), `docs/roteiros.md`, `apps/demo-triagem` |
| 02/12 | Todo PR atualiza este log; CI falha sem ele | PO | `CLAUDE.md`, `.github/workflows/ci.yml` (job `log`) |
| 03/12 | UI base: shadcn/ui new-york-v4 sem mudar API; tema sálvia, sem azul institucional; vidro só em superfícies, leitura quase opaca | PO | `apps/web/app/globals.css`, `apps/web/components/ui/` |
| 03/12 | Penpot não entra no projeto (ferramenta externa, versão na nuvem se quiser) | PO | `docs/log-desenvolvimento.md` |
