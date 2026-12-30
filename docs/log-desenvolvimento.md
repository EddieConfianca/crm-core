# Log de desenvolvimento — CRM Core

Log único do projeto. Montado a partir do `git log` e dos corpos dos PRs #1 a #14. Datas no
horário de Brasília (a API do GitHub registra em UTC; merges depois das 21h aparecem no dia
seguinte por lá).

**Regra fixa (CLAUDE.md):** todo PR atualiza este arquivo no mesmo PR — entrada no registro
cronológico, épico, tabela de marcos e índice de decisões quando houver. O CI falha se um PR
alterar código sem tocar neste arquivo.

## 1. Onde estamos

**Replanejamento de 04/12 (PR #16): CRM Jurídico primeiro, Core depois.** O produto segue como
CRM Jurídico (vertical previdenciário da ColaresJur) até o lançamento; o Core genérico vem
depois, extraído dele na F5. Prioridade atual: **F0 (infra) e F1 (chatbot + CRM)**. Plano
completo em [`docs/planejamento/2026-12-04-juridico-primeiro.md`](planejamento/2026-12-04-juridico-primeiro.md);
fases, épicos e marcos incorporados abaixo (seção 2 e épicos J0, E11 a E18).

O planejamento (docs do core, alinhamento, roteiros) e a fundação do CRM estão prontos: monorepo
pnpm com CI, schema Drizzle do core com RLS em todas as tabelas e testes de isolamento, módulos
Atendimento/Assinatura/Plataforma no banco, API v1 sob RLS, rotas de integração do Atendimento
com chave de API e autoria do Bot, seed idempotente da conta mestre ColaresJur e o motor de
regras de triagem (maternidade e BPC) com as decisões do advogado de 01/12 e 02/12 (M6a e lacuna
B, PR #12, `VERSAO_REGRAS` 0.4.0). A demo estática da triagem está no ar na Vercel (exceção só
para ela), já virou conversa só de texto e traz os passos M7a a M7c. Falta quase todo o lado de produção: o
servidor (Supabase, app, n8n, Evolution), o bot de verdade no WhatsApp, a assinatura digital e as
automações e telas. **Infra revista em 07/12:** a Oracle travou o upgrade e ficou sem capacidade
(conta cancelada, chamado de estorno aberto) e a Hostinger saiu por custo; o servidor do piloto
passa a ser o **PC Windows 11 do dono** com Docker Desktop (WSL2), publicado pelo **Cloudflare
Tunnel** em `crm.colaresjur.com.br`. O pacote `infra/local/` (PR #17) sobe tudo com um script;
Hostinger mensal fica como plano B. As telas começaram pela UI base (PR #14): componentes shadcn/ui, tema sálvia
com variante de vidro e a vitrine `/dev/componentes`. **M7 fechado em 08/12:** depois do setup com as
telas do PR #22, o dono entrou em `https://crm.colaresjur.com.br` com o login dele; a F0 está
concluída. Em 09/12 (PR #23) entram a recuperação de senha por e-mail (Resend), a troca de senha
em Configurações e o plano B `redefinir-senha.ps1`. Próximo passo pela ordem de 04/12: a F1 (E8,
E10, E11, marcos M8 e M9), com as pendências operacionais do E7 em paralelo. **F1 começou em
09/12 (PR #26):** o bot de triagem no WhatsApp está pronto no código (Evolution → app direto, sem
n8n; motor de diálogo da demo em `packages/juridico`; desfecho pelo `packages/regras`), mas sobe
com `BOT_ATIVO=false`: registra as mensagens em Conversas e só responde depois que o dono aprovar
os textos e ligar a chave. **M8 fechado em 09/12, ~16:30:** o dono ligou `BOT_ATIVO=true` e a Deyzi respondeu no número do bot. Sem piloto fechado: por decisão do dono, atende em produção quem mandar mensagem (tráfego pago).

**Estado em 18/12 (fim do dia):**
- **Atendimento:** a Deyzi atende WhatsApp, Instagram e Facebook. Faz triagem de salário-maternidade, BPC/LOAS e planejamento previdenciário. Marca reunião no Google Agenda do advogado quando a agenda está conectada e manda lembretes de follow-up.
- **Visual:** o CRM ganhou o visual "grafite + violeta" com menu no topo e telas fiéis ao canvas (#48, #50, #51). A cor é por conta (Kit de Marca).
- **Documentação nova:**
  - [`frontend.md`](frontend.md): como o app é montado e a prévia local para conferir telas;
  - [`identidade-visual.md`](identidade-visual.md): manual de cores, tipos, componentes, movimento e voz;
  - [`infra/local/MIGRAR.md`](../infra/local/MIGRAR.md): pacote para levar a operação para outro PC (`exportar.ps1` e `importar.ps1`).
- **Próximo:** M9 (MVP com leads reais), conectar a agenda do Dr. Antonio e Meta CAPI (adiado pelo dono).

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
| 04/12 | Replanejamento jurídico-primeiro: fases F0 a F5, épicos J0 e E11 a E18, marcos M7 a M13 | feito | #16 |
| 08/12 | Pacote de infra local: PC Windows + Docker Desktop + Cloudflare Tunnel (`infra/local/`) | feito | #17 |
| 08/12 | Infra local: portas configuráveis e conferidas antes de subir (bug no PC do dono) | feito | #18 |
| 08/12 | Infra local no ar no PC do escritório (primeira instalação real, `setup.ps1` até "Pronto") | feito | #19 |
| 08/12 | Nameservers de `colaresjur.com.br` trocados para a Cloudflare no Registro.br | feito | #20 |
| 08/12 | Túnel `crm-pc-escritorio` Healthy e `https://crm.colaresjur.com.br` abrindo pela internet (zona Active, HTTPS) | feito | #21 |
| 08/12 | Telas do MVP, passo 1: login em `/entrar`, middleware de sessão, barra lateral e tema cobalto (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 2: Início (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 3: Clientes (lista, novo, ficha) (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 4: Atendimentos (kanban por funil e ficha) (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 5: Tarefas (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 6: Conversas com Assumir e triagem na ficha (E10) | feito | #22 |
| 08/12 | Telas do MVP, passo 7: Configurações (funis e etapas, membros, benefícios, conta) (E10) | feito | #22 |
| 08/12 | **M7 CRM no ar no domínio (F0):** dono entrou em `https://crm.colaresjur.com.br` depois do setup com as telas do #22 | feito | #17 a #22 |
| 09/12 | Recuperação de senha por e-mail (Resend), troca de senha em Configurações e plano B `redefinir-senha.ps1` (E7) | feito; chave do Resend no PC e e-mail testado pelo dono | #23 |
| 09/12 | Bot de triagem no WhatsApp: webhook da Evolution direto no app, motor de diálogo em `packages/juridico`, CRM no desfecho, IA Groq opcional (E8) | feito; textos aprovados e bot ligado em 09/12 | #26 |
| 09/12 | **M8 Bot respondendo no número novo (F1):** Deyzi no ar em produção, sem piloto fechado (decisão do dono) | feito | #26 a #28 |
| 18/12 | Visual grafite + violeta, Kit de Marca, menu no topo e telas fiéis ao canvas (E10) | feito | #48, #50, #51 |
| 18/12 | Docs do frontend, manual de identidade visual e pacote de migração para outro PC (E7, E10) | feito | #52 |
| — | M9 MVP lançado: bot + CRM com leads reais (F1) | pendente | — |
| — | M10 Primeiro contrato assinado pelo CRM (F2) | pronto para testar (#59): falta o primeiro contrato real | #59 |
| — | M11 Intimações e prazos no CRM (LinkLei desligado) (F3) | pendente | — |
| — | M12 Primeiro honorário recebido pelo CRM (F4) | pendente | — |
| — | M13 Core extraído e primeiro cliente externo (F5) | pendente | — |

Os marcos pendentes anteriores ao replanejamento foram absorvidos: servidor Oracle com Docker →
M7; bot no ar no WhatsApp da conta mestre → M8; telas do CRM e automações → M9; assinatura
digital ponta a ponta → M10.

## 2. Plano jurídico-primeiro (04/12)

Fonte: [`docs/planejamento/2026-12-04-juridico-primeiro.md`](planejamento/2026-12-04-juridico-primeiro.md).

**Decisão do dono (04/12):** o produto segue como CRM Jurídico (vertical previdenciário da
ColaresJur) até o lançamento; o Core genérico vem depois, extraído dele. Prioridade do
advogado-chefe: sair com chatbot + CRM o mais rápido possível. O resto fica para fases futuras.

**Fork:** por ora o jurídico segue neste repositório; código só do jurídico vai para
`packages/juridico` e `apps/web/app/(juridico)`. O repositório separado do Core é criado na
Fase 5, quando o Core for vendido. Assim não há dois repositórios para manter durante o MVP.

### Fases de lançamento

| Fase | Entrega | Inclui | Critério para avançar | Épicos | Marcos |
| --- | --- | --- | --- | --- | --- |
| F0 Infra | CRM no ar com link | PC local + Cloudflare Tunnel (era Oracle; revisto em 07/12), domínio, HTTPS, Supabase, app, backups, monitoramento | Login da ColaresJur funcionando no domínio | E7 | M7 |
| F1 MVP | Chatbot + CRM | Bot de triagem no WhatsApp, Conversas com assumir, Negócios (kanban, seletor de funis, lápis), Contatos e ficha com triagem, Atividades, Início, Configurações mínimas, automações por seed, aviso LGPD | Piloto fechado 1 semana sem erro de regra; depois tráfego real | E8, E10, E11 | M8, M9 |
| F2 Fechamento | Contrato sem sair do WhatsApp | Assinatura digital própria, geração de contrato, Google Agenda para reuniões | Contrato assinado de ponta a ponta | E9, E12 | M10 |
| F3 Processos | Substituir o LinkLei | Processos (DataJud), intimações (DJEN), prazos com calendário forense, agenda de audiências e perícias, alertas | Equipe deixa de abrir o LinkLei | E13, E14 | M11 |
| F4 Financeiro e cliente | Cobrança e transparência | Financeiro (Pix Cora, honorários, destaque de RPV), página do cliente, relatórios | Honorário recebido pelo CRM | E15, E16 | M12 |
| F5 Previdenciário e Core | Diferencial e SaaS | Leitura de CNIS, acompanhamento no INSS, extração do Core genérico, multi-cliente com API oficial do WhatsApp | Primeiro cliente externo | E17, E18 | M13 |

**Status das fases (09/12):** F0 concluída em 08/12 com o M7 (critério cumprido: login da
ColaresJur funcionando no domínio); as pendências operacionais do E7 (chave do Resend, backup
agendado e testado, monitor de disponibilidade, BitLocker) seguem sem bloquear a F1. F1 em
andamento (telas do MVP no #22).

### Marcos por fase

| Marco | Fase | Status |
| --- | --- | --- |
| M7 CRM no ar no domínio (PC local + Cloudflare Tunnel) | F0 | **feito em 08/12** — dono entrou em `https://crm.colaresjur.com.br` com as telas do #22 (túnel do #21) |
| M8 Bot respondendo no número novo | F1 | feito em 09/12 (#26 a #28) |
| M9 MVP lançado: bot + CRM com leads reais | F1 | pendente |
| M10 Primeiro contrato assinado pelo CRM | F2 | pendente |
| M11 Intimações e prazos no CRM (LinkLei desligado) | F3 | pendente |
| M12 Primeiro honorário recebido pelo CRM | F4 | pendente |
| M13 Core extraído e primeiro cliente externo | F5 | pendente |

### Infraestrutura e tecnologia por fase

- **F0 (revisto em 07/12):** PC Windows 11 do dono (Ryzen 5 5500, 32 GB, RTX 3060) com Docker Desktop (WSL2), Docker Compose, Cloudflare Tunnel (HTTPS da Cloudflare, sem porta aberta), Supabase self-hosted, app Next.js standalone, backup diário pg_dump em pasta local com rotação de 7 dias + cópia externa semanal em disco cifrado, BitLocker, monitor de disponibilidade gratuito, SMTP gratuito para e-mails de login, domínio `colaresjur.com.br` com DNS na Cloudflare. Plano B: Hostinger mensal. *Antes (04/12):* VM Oracle Always Free ARM com Caddy e Object Storage — descartada (Oracle travou o upgrade e ficou sem capacidade).
- **F1:** Evolution API + Redis (Baileys só na conta mestre), n8n self-hosted, chave Groq (Zero Data Retention), chip novo para o número do bot, pgcrypto para dados sensíveis.
- **F2:** geração de PDF no servidor, carimbo de tempo (OpenTimestamps ou TSA RFC 3161 gratuita), armazenamento de evidências por 5 anos, Google Cloud OAuth (Agenda).
- **F3:** API pública DataJud (chave pública do CNJ; só metadados, sem segredo de justiça), consulta ao DJEN por OAB (comunica.pje.jus.br), agendador de jobs (pg_cron ou n8n), tabela de feriados forenses por tribunal mantida pelo escritório.
- **F4:** API da Cora (Pix e webhooks), relatórios.
- **F5:** extração de texto de PDF (e OCR se o CNIS vier escaneado), API oficial do WhatsApp (Cloud API) para clientes externos, cobrança do SaaS.

**Custo previsto até F4:** perto de zero (domínio e chip). A F5 introduz custos por cliente (IA paga, API oficial do WhatsApp).

## 3. Épicos

Ordem do replanejamento de 04/12: J0; F0 = E7; F1 = E8, E10, E11; F2 = E9, E12; F3 = E13, E14;
F4 = E15, E16; F5 = E17, E18. E0 a E6 são anteriores ao replanejamento e estão feitos.

### J0 — Estratégia jurídico-primeiro

- **Objetivo:** registrar o replanejamento de 04/12: CRM Jurídico (vertical previdenciário da ColaresJur) até o lançamento, Core genérico extraído depois.
- **Fase:** transversal.
- **Status:** feito (04/12).
- **PRs:** #16.
- **Entregas:** `docs/planejamento/2026-12-04-juridico-primeiro.md` (fases F0 a F5, épicos, marcos M7 a M13, infraestrutura por fase); este log reorganizado por fase; `CLAUDE.md` com produto atual, local do código só do jurídico e prioridade F0/F1.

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

### E7 — Infra local (PC + Cloudflare Tunnel)

- **Objetivo:** servidor do piloto rodando Supabase auto-hospedado, app, n8n e Evolution, com backup, publicado no domínio.
- **Fase:** F0 (marco M7).
- **Status:** **M7 feito em 08/12** — pacote de infra feito (#17), corrigido para portas reservadas do Windows (#18), no ar no PC do escritório desde 08/12 (#19), publicado em `https://crm.colaresjur.com.br` pelo túnel desde 08/12, 17:20 (#21) e, depois do setup com as telas do #22, **o dono entrou no domínio com o login dele**. Recuperação e troca de senha com e-mail pelo Resend no código (#23). Pendências operacionais (não bloqueiam a F1): chave do Resend e domínio verificado no PC, backup agendado e testado, monitor de disponibilidade, BitLocker e PC sem suspender.
- **PRs:** #17, #18, #19, #20, #21, #23, #52 (pacote de migração para outro PC: `exportar.ps1`, `importar.ps1`, `MIGRAR.md`).
- **Mudança de 07/12 (dono):** sai a VM Oracle (travou o upgrade da conta e ficou sem capacidade; conta cancelada, chamado de estorno aberto); Hostinger descartada por custo e mantida como plano B mensal. Servidor = PC Windows 11 do dono com Docker Desktop (WSL2), exposto pelo Cloudflare Tunnel em `crm.colaresjur.com.br` (zona criada na Cloudflare; nameservers `cheryl`/`jaziel` trocados no Registro.br em 08/12, aguardando a zona ficar Active). Só piloto fechado: PC desligado = sistema fora.
- **Entregas:**
  - #17: `infra/local/` com `docker-compose.yml` (Supabase mínimo: db, auth, rest, kong, meta, studio; app standalone; n8n; Evolution + Redis; cloudflared por perfil), portas só em `127.0.0.1`, volumes nomeados, `restart: unless-stopped`, limites de memória; `.env.example`; `setup.ps1` idempotente (segredos, JWT anon/service, bancos do n8n e da Evolution, migrations, login do dono, seed da conta mestre); `backup.ps1` (pg_dump diário com rotação e tarefa no Agendador) e `db/restaurar.sh`; README para leigo; `apps/web/Dockerfile`.
  - #18: portas publicadas viram `PORTA_DB`, `PORTA_API`, `PORTA_STUDIO`, `PORTA_APP`, `PORTA_N8N` e `PORTA_EVOLUTION` no `.env` (padrões 15432, 15421, 15423, 13000, 15678, 18080); `setup.ps1` migra o `.env` antigo e confere cada porta (faixas reservadas do `netsh` e `Get-NetTCPConnection`) antes de subir, com sugestão de porta livre.
  - #19 (registro): primeira instalação real no PC do escritório em 08/12 — todos os contêineres no ar, `setup.ps1` validado no Windows 11.
  - #21 (registro): túnel `crm-pc-escritorio` Healthy, rota `crm.colaresjur.com.br` → `http://app:3000`, zona Active e certificado universal ativo; página inicial abrindo pela internet.
  - M7 (08/12, sem PR): setup rodado no PC com as telas do #22; dono entrou em `https://crm.colaresjur.com.br`.
  - #23: SMTP do Auth pelo Resend (`smtp.resend.com:465`, usuário `resend`, senha = `RESEND_API_KEY`), remetente, nome e Reply-To pelo `.env` (`EMAIL_REMETENTE`, `EMAIL_NOME`, `EMAIL_RESPONDER_PARA`), `SITE_URL` e lista de redirecionamento de `DOMINIO_CRM`, link de 1 hora, mínimo 6 no Auth; modelo do e-mail em português servido pelo app; telas `/esqueci-senha`, `/redefinir-senha` e Configurações > Segurança; rotas `/api/v1/auth/esqueci-senha`, `/redefinir-senha` e `/trocar-senha`; `setup.ps1` completa o `.env` com as variáveis novas do modelo e avisa sem a chave; `redefinir-senha.ps1` (plano B) versionado; README com o passo 10 (Resend).
- **Entregas previstas:** `n8n.` atrás do Cloudflare Access (opcional); monitor de disponibilidade; janela mensal de atualização; e-mails de convite e troca de e-mail quando houver convite de membros (E10).
- **Critério para avançar:** login da ColaresJur funcionando no domínio — **cumprido em 08/12**.

### E8 — Bot no ar

- **Objetivo:** bot de triagem no WhatsApp da conta mestre.
- **Fase:** F1 (marcos M8 e M9).
- **Status:** em andamento. **No ar desde 09/12** (M8): Deyzi atende em produção no número do bot; ajustes de abertura em #27/#28.
- **PRs:** #26, #27, #28
- **Feito (#26):** motor de diálogo da demo extraído para `packages/juridico` (demo e bot usam o mesmo), webhook `MESSAGES_UPSERT` da Evolution direto no app (`/api/interno/whatsapp`, sem n8n), estado do bot por conversa (`estado_bot`), CRM no desfecho (cliente, atendimento na etapa certa, motivo, tarefa de retorno), CPF e laudo cifrados em `dado_sensivel`, consentimento LGPD, IA Groq opcional (extração e Whisper), `conectar-whatsapp.ps1` e passo 12 do README.
- **Próximos (sprint seguinte):** funis separados por benefício (Salário-maternidade e BPC/LOAS); mensagem final da triagem chamativa ("Você pode ter direito ao salário-maternidade!") seguida das opções de agenda; envio de mensagens pela equipe no CRM.
- **Entregas previstas:** orquestrador de conversa (estado e roteamento pelo motor de regras), IA Groq só como apoio para extrair dados (nunca decide desfecho), fluxos no n8n chamando `/api/v1/integracoes/atendimento/*`, Evolution conectada (não oficial só na conta mestre), aviso LGPD (ponto 15) e textos aprovados.
- **Escopo pelo replanejamento de 04/12:** orquestrador de conversa no app (portar o motor de diálogo da demo), Groq só como apoio de interpretação, regra de só atender contato novo, assumir conversa, n8n + Evolution. Infra da F1: Evolution API + Redis (Baileys só na conta mestre), n8n self-hosted, chave Groq (Zero Data Retention), chip novo para o número do bot, pgcrypto para dados sensíveis.

### E9 — Assinatura digital

- **Objetivo:** envelopes, link de uso único, código por WhatsApp e evidência final.
- **Fase:** F2 (marco M10) — inalterado no replanejamento de 04/12.
- **Status:** núcleo feito (#59, modelo LinkLei, grátis); opcionais (gov.br, lacre, carimbo de tempo, selo ICP) no próximo PR.
- **PRs:** #59.
- **Entregas previstas:** rotas `/a/:token`, `/a/:token/codigo`, `/a/:token/assinar`, geração de evidência, guarda de 5 anos. Pela F2: assinatura digital própria, geração de contrato, geração de PDF no servidor, carimbo de tempo (OpenTimestamps ou TSA RFC 3161 gratuita), armazenamento de evidências por 5 anos.
- **Critério para avançar (F2):** contrato assinado de ponta a ponta.

### E10 — Telas do MVP

- **Objetivo:** as telas do CRM (contatos, pipeline, atividades, conversas, campos personalizados, chaves de API) e o motor de automações.
- **Fase:** F1 (marco M9). Pelo replanejamento de 04/12, E10 passa a ser parte da F1 com o escopo do MVP: Início, Negócios, Conversas, Contatos/ficha, Atividades, Configurações (membros, funis, etapas, lápis).
- **Status:** em andamento — UI base feita (#14); os 7 passos das telas do MVP feitos em `apps/web/app/(juridico)` no PR #22; automações pendentes. Visual grafite + violeta, Kit de Marca e Início novo no #48. Etapa do funil (qualificar/desqualificar) direto na conversa no #54.
- **PRs:** #14, #22, #23 (Segurança), #30 (soft UI), #31 (vidro líquido em CSS), #48 (visual grafite + violeta, Kit de Marca, Início novo), #50 (telas fiéis ao canvas, menu no topo), #51 (mola no menu), #52 (docs do frontend e identidade visual), #54 (etapa do funil na conversa), #55 (Jornada fiel ao canvas).
- **Entregas:**
  - #14 (UI base): 19 componentes shadcn/ui (new-york-v4) em `apps/web/components/ui`; tema sálvia nas variáveis do shadcn (`apps/web/app/globals.css`), Inter auto-hospedada, raio 12px; utilitário `.glass` e variante `glass` em `Card`, `SheetContent` e `BarraLateral`; vitrine `/dev/componentes` (só fora de produção).
  - #22 passo 1 (login e estrutura): tema cobalto `#0047ab` no lugar do sálvia; `/entrar` (e-mail e senha) com `POST /api/v1/auth/login` e `/auth/logout`, sessão do Supabase em cookie httpOnly (`Secure` quando chega por HTTPS); `middleware.ts` protege as páginas e renova a sessão; layout com a barra lateral do protótipo (Agenda e "Em breve" desativados, Sair no rodapé, menu lateral no celular); `/` leva a `/inicio`.
  - #22 passo 2 (Início): saudação com data no fuso da conta, 3 números (clientes, atendimentos abertos, tarefas de hoje pendentes), tarefas de hoje com marcar/desmarcar e aviso de atrasadas, últimos 5 clientes com benefícios e origem.
  - #22 passo 3 (Clientes): lista com busca, filtros (origem, benefício, responsável) e paginação; painel Novo cliente (vários telefones com principal, origem, responsável, observações, "Abrir atendimento agora" com benefícios, funil, etapa e valor); ficha com dados, tarefas, atendimentos, histórico (notas e tarefas) com nota rápida, Registrar conversa, Editar (com telefones) e Novo atendimento. Rota nova `GET /api/v1/membros`.
  - #22 passo 4 (Atendimentos): kanban por funil com seletor (padrão, definir padrão), arrastar entre etapas (e menu "Mover para" no cartão), colunas perdidas recolhidas, busca e filtros, visão em lista, Novo atendimento (com busca de cliente); ficha com etapas clicáveis, Marcar ganho, Marcar perdido com motivo, detalhes que salvam sozinhos, cliente, tarefas e histórico.
  - #22 passo 5 (Tarefas): abas Hoje, Atrasadas, Próximas e Concluídas com contagem, filtro por tipo, Nova tarefa (tipo, o que fazer, vencimento, cliente com busca, atendimento do cliente), marcar/desmarcar na hora; contador de tarefas de hoje na barra lateral.
  - #22 passo 6 (Conversas): caixa de conversas (lista com abas Todas/Bot/Humano/Encerradas, mensagens por dia, triagem com campos, benefício e aviso LGPD), Assumir conversa, contador de conversas aguardando humano na barra lateral e seção "Triagem do bot" na ficha do cliente. Rotas novas `GET /api/v1/atendimento/conversas`, `/:id`, `/:id/mensagens` e `POST /:id/assumir`, sob RLS; view `conversa_resumo` (security_invoker).
  - #22 passo 7 (Configurações): seções Funis e etapas (criar, renomear, padrão, arquivar; etapas com nome, tipo, ordem por arrastar ou setas, nova e excluir com trava), Membros (só leitura), Benefícios (novo, nome, cor, ativo, ordem) e Conta (nome e fuso, só o dono). Campos do escritório, Nomes no sistema, Integrações e chaves e Segurança aparecem como "em breve". Rotas novas `GET`/`PATCH /api/v1/conta`; auditoria da conta por trigger.
  - #23 (E7): Configurações > Segurança com Trocar senha; `/esqueci-senha` e `/redefinir-senha`; link "Esqueci minha senha" em `/entrar`.
- **Entregas previstas:** telas de contatos, pipeline, atividades, conversas, campos personalizados e chaves de API; motor de automações (a seed da conta mestre já deixou de fora por isso); assumir conversa (`POST /atendimento/conversas/:id/assumir`). Pela F1: Negócios com kanban, seletor de funis e lápis; Contatos e ficha com triagem; Conversas com assumir; Configurações mínimas; automações por seed. Telas só do jurídico em `apps/web/app/(juridico)`.

### E11 — Operação do piloto

- **Objetivo:** colocar o MVP em uso real com segurança.
- **Fase:** F1 (marcos M8 e M9).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** número novo, textos aprovados pelo advogado, aviso LGPD, treinamento da equipe, piloto fechado e aberto.
- **Critério para avançar (F1):** piloto fechado 1 semana sem erro de regra; depois tráfego real.

### E12 — Agenda

- **Objetivo:** reuniões marcadas pelo bot na agenda da equipe.
- **Fase:** F1 (antecipado da F2 pelo dono em 16/12).
- **Status:** em andamento: Deyzi oferece horários e marca a reunião com Google Meet (#40); aba Agenda (#41). Falta: remarcar/cancelar pelo WhatsApp, lembrete no dia, feriados.
- **PRs:** #40, #41, #45
- **Entregas previstas:** Google Agenda OAuth por usuário, reuniões criadas pelo bot, aba Agenda. Infra: Google Cloud OAuth (Agenda), README passo 14. Depois: remarcar/cancelar pelo WhatsApp, lembrete no dia, feriados.

### E21 — Assistente

- **Objetivo:** comandos rápidos do escritório numa conversa, sem sair da tela.
- **Fase:** F1 (pedido do dono em 23/12).
- **Status:** camada 1 feita (#58); camada 2 (IA) pendente.
- **PRs:** #58.

### E13 — Processos e intimações

- **Objetivo:** substituir o LinkLei no acompanhamento de processos.
- **Fase:** F3 (marco M11); antecipado em 27/12 a pedido do Dr. Antonio.
- **Status:** em andamento (publicações do DJEN e andamento pelo DataJud entregues; falta o Diário do Amazonas, só se o teste mostrar buraco).
- **PRs:** #57 (PR 1 e 2 juntos).
- **Entregas do #57:** advogados monitorados (Configurações › Publicações), busca no DJEN por OAB a cada 6 h pelo agendador do app, caixa "Publicações" (novas, sem caso, lidas), vínculo publicação → processo → atendimento, tarefa "Ler N publicações novas", contador no menu; andamento pelo DataJud (movimentações uma vez por dia ou "Atualizar agora"), fases do processo, página do processo e cartão "Processos" na ficha do cliente.
- **Entregas previstas:** cadastro de processo por número CNJ, movimentações pela API DataJud, intimações pelo DJEN por OAB, deduplicação, vínculo com negócio. Infra: API pública DataJud (chave pública do CNJ; só metadados, sem segredo de justiça), consulta ao DJEN por OAB (comunica.pje.jus.br), agendador de jobs (pg_cron ou n8n).
- **Critério para avançar (F3):** equipe deixa de abrir o LinkLei.

### E14 — Prazos

- **Objetivo:** prazos e agenda processual calculados e auditáveis.
- **Fase:** F3 (marco M11).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** cálculo em dias úteis com feriados nacionais e forenses por tribunal, auditoria do cálculo, agenda de audiências e perícias, alertas no WhatsApp da equipe. Infra: tabela de feriados forenses por tribunal mantida pelo escritório.

### E15 — Financeiro

- **Objetivo:** cobrança e honorários pelo CRM.
- **Fase:** F4 (marco M12).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** honorários contratuais e de êxito, cobrança Pix (Cora), destaque de honorários em RPV, conciliação, relatórios. Infra: API da Cora (Pix e webhooks).
- **Critério para avançar (F4):** honorário recebido pelo CRM.

### E16 — Página do cliente

- **Objetivo:** transparência para o cliente do escritório.
- **Fase:** F4 (marco M12).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** link seguro por caso, status em linguagem simples.

### E17 — Previdenciário

- **Objetivo:** diferencial previdenciário do produto.
- **Fase:** F5 (marco M13).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** leitura do CNIS em PDF, períodos e qualidade de segurado, acompanhamento de requerimento no INSS. Infra: extração de texto de PDF (e OCR se o CNIS vier escaneado).

### E18 — Extração do Core

- **Objetivo:** transformar o núcleo genérico em SaaS.
- **Fase:** F5 (marco M13).
- **Status:** pendente.
- **PRs:** —
- **Entregas previstas:** separar núcleo genérico, repositório próprio, planos e cobrança do SaaS, multi-cliente com API oficial do WhatsApp (Cloud API) para clientes externos. A F5 introduz custos por cliente (IA paga, API oficial do WhatsApp).
- **Critério para avançar (F5):** primeiro cliente externo.

## 4. Registro cronológico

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

### 04/12 — PR #16: replanejamento jurídico-primeiro (J0)

- **O que mudou:** `docs/planejamento/2026-12-04-juridico-primeiro.md` com fases F0 a F5, épicos novos (J0, E11 a E18), marcos M7 a M13 e infraestrutura por fase; este log com o resumo do topo, a tabela de marcos, a nova seção 2 (plano por fase), épicos com fase e critério para avançar (E10 vira "Telas do MVP" na F1) e seções renumeradas; `CLAUDE.md` com produto atual, local do código só do jurídico, extração do Core na F5 e prioridade F0/F1.
- **Decisões:** dono em 04/12 — o produto segue como CRM Jurídico (vertical previdenciário da ColaresJur) até o lançamento; Core genérico extraído na F5. Jurídico segue neste repositório; código só do jurídico em `packages/juridico` e `apps/web/app/(juridico)`; repositório separado do Core só na F5. Prioridade do advogado-chefe: chatbot + CRM o mais rápido possível (F0 e F1). Custo até F4 perto de zero (domínio e chip).
- **Pendências:** F0 (E7, M7); F1 (E8, E10, E11, M8, M9). Marcos pendentes antigos absorvidos por M7 a M10.

### 04 a 07/12 — Oracle abandonada (E7, sem PR)

- **O que aconteceu:** o upgrade da conta Oracle para pague-pelo-uso (PAYG) ficou travado em "in progress" desde 04/12, com reserva de US$ 100 (cerca de R$ 537) no cartão. Chamado de billing 16914615 aberto em 05/12; em 07/12, comentário no chamado pedindo cancelar o upgrade e estornar a reserva. O loop de criação da VM ARM (sem capacidade na região) foi parado.
- **Decisões:** Oracle abandonada para o projeto.
- **Pendências:** acompanhar o chamado 16914615 até o estorno da reserva.

### 06/12 — Domínio colaresjur.com.br (E7, sem PR)

- **O que aconteceu:** domínio `colaresjur.com.br` registrado no Registro.br (R$ 40/ano, no CNPJ do escritório). Zona criada na Cloudflare (plano Free), com nameservers `cheryl` e `jaziel`.
- **Decisões:** DNS do domínio na Cloudflare Free (necessário para o Cloudflare Tunnel).
- **Pendências:** esperar a zona ficar Active (nameservers trocados em 08/12, ver abaixo).

### 06/12 — Protótipos no canvas de design (E10, sem PR)

- **O que aconteceu:** protótipos das telas do MVP no canvas de design: barra lateral no estilo do LinkLei (Início, Conversas, Atendimentos, Clientes, Tarefas, Agenda; "em breve": Documentos/assinaturas na F2, Processos e Intimações na F3, Financeiro e Relatórios na F4; Configurações); telas Início, Clientes com cadastro manual, Ficha do cliente, Ficha do atendimento, Tarefas e Configurações.
- **Decisões:**
  - Rótulos na interface do jurídico: Contato → Cliente, Negócio → Atendimento, Serviço → Benefício, Atividade → Tarefa (só textos de UI; tabelas e API mantêm os nomes do core).
  - Tema cobalto `#0047ab` no protótipo. O código ainda usa o tema sálvia do PR #14.
- **Pendências:** levar os protótipos para o código (E10); trocar o tema sálvia pelo cobalto; aplicar os rótulos novos.

### 07 e 08/12 — Hostinger descartada, servidor no PC do dono (E7, sem PR)

- **O que aconteceu:** avaliada a VPS Hostinger KVM 2. Descartada porque o dono não quer pagar o plano anual adiantado e o mensal sai a R$ 108,99. Os planos gratuitos da AWS, GCP e Azure também foram descartados: duram pouco ou têm só 1 GB de RAM, pouco para Supabase + n8n + Evolution.
- **Decisões:** servidor do piloto no PC Windows do dono (Docker Desktop + Cloudflare Tunnel); Hostinger mensal fica como plano B. Implementado no PR #17.
- **Pendências:** —

### 08/12 — PR #17: infra local com Docker Desktop e Cloudflare Tunnel (E7)

- **O que mudou:** `infra/local/` novo: `docker-compose.yml` com Supabase mínimo (Postgres 17, GoTrue, PostgREST, Kong, postgres-meta, Studio só em `localhost:54323`) nas mesmas versões que o Supabase CLI 3.4 usa no CI, app Next standalone, n8n 3.5, Evolution 2.3.8 + Redis e cloudflared (perfil `tunel`, token pelo `.env`); todas as portas em `127.0.0.1`, volumes nomeados, `restart: unless-stopped`, limites de memória (teto somado de cerca de 7,6 GB). `kong/kong.yml` com marcadores de chave (trocados na subida). `db/`: senhas dos papéis internos na criação do volume, bancos `n8n` e `evolution` no mesmo Postgres com papéis próprios, aplicação das migrations com registro em `supabase_migrations.schema_migrations` (mesma tabela do CLI), backup e restauração. `setup.ps1` (PowerShell 5.1, idempotente), `backup.ps1 [-Registrar]`, `comum.ps1`, `.env.example` e README passo a passo. `apps/web/Dockerfile` multi-estágio (alvos `app` e `ferramentas`), `.dockerignore` e `.gitattributes` (`.sh` sempre LF). `CLAUDE.md`: hospedagem e estrutura. `docs/alinhamento.md`: nota da revisão de 07/12 na seção Hospedagem.
- **Decisões:**
  - 07/12 (dono): servidor do piloto = PC Windows 11 do dono com Docker Desktop (WSL2) + Cloudflare Tunnel; Oracle cancelada (travou o upgrade, sem capacidade; chamado de estorno aberto); Hostinger mensal como plano B. Só piloto fechado.
  - Sem Caddy: o HTTPS é da Cloudflare; nada exposto na rede local; só o app vai para o túnel. n8n pela internet só atrás do Cloudflare Access; Studio, Kong e Evolution nunca no túnel.
  - n8n e Evolution em bancos próprios no mesmo Postgres (um só backup, menos memória); sessão do WhatsApp fica fora do backup (lê o QR de novo).
  - Signup fechado no Auth (`DISABLE_SIGNUP=true`); o setup cria o login do dono pela API admin com senha provisória mostrada uma vez, e o seed roda com `--gerar-chave`.
  - Migrations aplicadas como `postgres`, cada arquivo numa transação com seu registro; arquivo já registrado é pulado (nunca reaplicado).
  - Backup inclui cópia do `.env` (sem ele não há restauração); cópia externa só em disco com BitLocker To Go.
- **Validação:** pilha subida no ambiente do Claude Code (Docker Linux): todos os serviços saudáveis; migrations aplicadas e reaplicação sem efeito; seed e login do dono pelo Kong; `/api/v1/auth/me` e `/api/v1/pipelines` pelo app; `pnpm db:test` (631) e `pnpm test:api` (163) passando contra a pilha (com signup e autoconfirmação ligados só para o teste); backup, `down -v` e restauração com login de volta. Os `.ps1` não rodaram aqui (sem PowerShell no ambiente): primeira execução no PC do escritório.
- **Pendências:** rodar no PC do escritório; terminar a troca de nameservers e criar o túnel; tela de login no domínio (M7); SMTP; monitor de disponibilidade; `docs/planejamento/2026-12-04-juridico-primeiro.md` e o README da demo ainda citam Oracle (histórico; este log manda); URL pública do Supabase para o navegador quando houver login no front.

### 08/12 — PR #18: portas configuráveis no servidor local (E7)

- **O que mudou:** primeiro teste real do `setup.ps1` no PC do dono (08/12) falhou: parou em `docker compose up -d db` com `ports are not available: exposing port TCP 127.0.0.1:54322 ... bind: Normalmente é permitida apenas uma utilização de cada endereço de soquete` (faixa reservada pelo Hyper-V/WSL ou porta em uso). Todas as portas do `infra/local/docker-compose.yml` saem do `.env` com padrão: `PORTA_DB` 15432, `PORTA_API` 15421, `PORTA_STUDIO` 15423, `PORTA_APP` 13000, `PORTA_N8N` 15678, `PORTA_EVOLUTION` 18080; `API_EXTERNAL_URL` e a URL pública do Studio seguem `PORTA_API`. `setup.ps1`: acrescenta as portas que faltam no `.env` e troca as que ainda estão no valor antigo (54322, 54321, 54323, 3000, 5678, 8080), limpa o `API_EXTERNAL_URL` antigo; antes de subir, confere cada porta contra `netsh interface ipv4 show excludedportrange protocol=tcp` e `Get-NetTCPConnection` (ignorando as que os próprios contêineres do CRM já usam), porta repetida e valor inválido, e para dizendo qual variável trocar e qual porta livre usar; health check, criação do dono e resumo usam `PORTA_API` e as demais. `.env.example` e README (tabela de portas, seção "Erro de porta") atualizados. `backup.ps1` não usa porta (roda tudo por `docker compose exec`), sem mudança.
- **Decisões:**
  - Regra nova do dono: comandos para ele sempre em PowerShell, com passo a passo para leigo.
  - Portas do servidor local configuráveis, com padrões fora das faixas dinâmicas comuns do Windows e fora das portas do Supabase local de desenvolvimento (543xx), para os dois poderem rodar no mesmo PC; valor escolhido à mão no `.env` nunca é sobrescrito.
- **Validação:** `docker compose config` com `.env` vazio e com portas definidas; banco, Auth e Kong subindo nas portas novas e `API_EXTERNAL_URL` derivada de `PORTA_API`; formato do `docker ps` usado para reconhecer as portas do próprio CRM. Os `.ps1` seguem sem rodar aqui (sem PowerShell no ambiente).
- **Pendências:** rodar `git pull` + `setup.ps1` no PC do dono; as do #17 continuam.

### 08/12 — PR #19: primeira instalação real no PC do escritório (E7, M7)

- **O que aconteceu:** depois do #18, o dono rodou `git pull` + `setup.ps1` no PC do escritório e o setup terminou com "Pronto". Docker Compose subiu 71/71. Contêineres no ar:
  - app `crm/app:local` (healthy, `127.0.0.1:13000`);
  - db `supabase/postgres:17.12.0.002` (healthy, `:15432`);
  - auth `supabase/gotrue:v2.198.0` (healthy);
  - rest `postgrest/postgrest:v16.6`;
  - kong `kong:2.8.1` (healthy, `:15421`);
  - meta `supabase/postgres-meta:v1.0.0`;
  - studio `supabase/studio:2026.11.23-sha-4a73166` (healthy, `:15423`);
  - n8n `n8nio/n8n:3.5.4` (`:15678`, health ainda "starting" no fim do setup);
  - evolution `evoapicloud/evolution-api:v2.3.8` (`:18080`);
  - redis `redis:7.4-alpine` (healthy).

  Volumes criados: `crm_evolution_instancias`, `crm_n8n_dados` e `crm_redis_dados`, além do volume do banco. Primeira execução real dos `.ps1` no Windows 11 validada (setup ok depois da correção de portas do #18). Login do dono e chave de API do n8n gerados e guardados pelo dono fora do repositório. Neste PR: `CLAUDE.md` com a regra de comandos em PowerShell para o dono.
- **Decisões:** regra do dono no `CLAUDE.md` (Como trabalhar): comandos para ele sempre em PowerShell, inclusive para criar e editar arquivos; passo a passo para leigo, um comando por bloco, dizendo onde clicar e o que deve aparecer.
- **Pendências para fechar o M7:** rodar `backup.ps1 -Registrar` e testar um backup; criar o túnel na Cloudflare e publicar `crm.colaresjur.com.br`; tela de login; SMTP; monitor de disponibilidade; BitLocker e PC sem suspender.

### 08/12 — PR #20: nameservers trocados e resumo para o escritório (E7)

- **O que aconteceu:**
  - 08/12, 15:13 (Brasília): servidores DNS de `colaresjur.com.br` trocados no Registro.br para `cheryl.ns.cloudflare.com` e `jaziel.ns.cloudflare.com`. O Registro.br respondeu "DNS atualizado com sucesso"; a delegação está em transição. Quando a zona ficar **Active** na Cloudflare, criar o túnel `crm-pc-escritorio`.
  - 08/12: criado o documento "CRM Jurídico ColaresJur — o que fizemos até 08/12/2026" (https://claude.ai/artifact/UNyq3uDVD7USWFUm61AwsE) para o dono e o advogado-chefe. Cada tema tem dois blocos: um técnico e um em palavras simples.
- **Decisões:** —
- **Pendências para fechar o M7:** esperar a zona Active; criar o túnel `crm-pc-escritorio` e publicar `crm.colaresjur.com.br`; rodar `backup.ps1 -Registrar` e testar um backup; tela de login; SMTP; monitor de disponibilidade; BitLocker e PC sem suspender.

### 08/12 — PR #21: túnel no ar e `crm.colaresjur.com.br` publicado (E7, M7)

- **O que aconteceu:**
  - Túnel `crm-pc-escritorio` criado na Cloudflare (Networking > Tunnels, tipo cloudflared).
  - Primeira tentativa de pôr o token no `.env` falhou: o `Read-Host` foi respondido vazio e o setup subiu sem o perfil `tunel` (sem a linha "Na internet" no resumo e sem contêiner `cloudflared`). O token foi gravado no `.env` pelo Claude através da pasta conectada do app desktop; o dono rodou `setup.ps1 -SemBuild` e o contêiner `crm-cloudflared-1` (`cloudflare/cloudflared:2025.11.1`) subiu. Túnel **Healthy**, 1 réplica.
  - Rota (Published application) criada no túnel: `crm.colaresjur.com.br` → `http://app:3000`; o registro DNS foi criado pela própria Cloudflare.
  - Registro.br: depois da troca de nameservers (15:12) o domínio ficou "em transição" por cerca de 2 horas antes de publicar a delegação para a Cloudflare. Às 17:20 o DNS público já respondia `cheryl`/`jaziel`, a zona estava **Active** e o certificado universal (`*.colaresjur.com.br`, até 08/03/2027) ativo.
  - `https://crm.colaresjur.com.br` abre pela internet com HTTPS e mostra a página provisória do app ("CRM Core — Em construção").
  - Achados no PC: (a) a Cloudflare marca a versão 2025.11.1 do cloudflared como "Unsupported"; (b) `crm-n8n-1` aparece como `unhealthy`; (c) um segundo projeto no Docker, `crmcore`, é o Supabase antigo do `supabase start` (12 contêineres, cerca de 3,4 GB de RAM, portas 54321 a 54327) e não é usado pelo servidor; (d) em `infra/local/` ficaram `.env.antes-token` (cópia do `.env` anterior, ignorada pelo Git) e `SUBIR-CRM.cmd` (atalho de dois cliques para o `setup.ps1 -SemBuild`, não versionado).
- **Decisões:**
  - O token do túnel apareceu no chat durante a instalação; a troca do token fica para depois, por decisão do dono.
  - Controle do computador pelo Claude: terminais (PowerShell) só aceitam cliques, não digitação. Comandos continuam com o dono; o Claude edita arquivos pela pasta conectada e confere no Docker Desktop e na Cloudflare.
- **Pendências para fechar o M7:** tela de login no domínio; rodar `backup.ps1 -Registrar` e testar um backup; SMTP; monitor de disponibilidade; BitLocker e PC sem suspender. Outras: trocar o token do túnel (Cloudflare > túnel > Rotate token, novo token no `.env`, `setup.ps1 -SemBuild`); atualizar a imagem do cloudflared; investigar o `unhealthy` do n8n; parar o projeto `crmcore` antigo; decidir se `SUBIR-CRM.cmd` entra no repositório.

### 08/12 — PR #22, passo 1: login e estrutura das telas (E10, M7)

- **O que mudou:** tema do app trocado do sálvia para o cobalto dos protótipos (`#0047ab`, acento `#e6eefa`, manchas de fundo atrás do vidro) em `apps/web/app/globals.css`. Telas do jurídico em `apps/web/app/(juridico)`: `entrar/` (React Hook Form + Zod) e `(app)/` (layout com a barra lateral do protótipo: Início, Conversas, Atendimentos, Clientes, Tarefas; Agenda e os itens "Em breve" desativados com a fase; Configurações; usuário e botão Sair no rodapé; no celular, menu lateral). Rotas públicas `POST /api/v1/auth/login` e `POST /api/v1/auth/logout` (`lib/api/recursos/sessao.ts`). `apps/web/middleware.ts`: sem sessão, página vai para `/entrar?para=<caminho>`; com sessão, `/entrar` e `/` vão para `/inicio`; renova o token vencido também nas chamadas da API com cookie. `@tanstack/react-query` adicionado; cliente `_lib/api.ts` (401 leva para `/entrar`). Teste `tests/sessao.test.ts` (6 casos) e `email` no usuário de teste de `tests/apoio.ts`.
- **Decisões:**
  - Login pelo servidor (rota da API), não pelo navegador: o navegador nunca recebe a chave anon nem o token; a sessão fica em cookie httpOnly, `SameSite=Lax`, `Secure` quando `x-forwarded-proto` é `https` (Cloudflare Tunnel). Assim o compose do PC não precisa expor a URL do Supabase para o navegador (pendência do #17 resolvida).
  - Redirecionamentos do middleware usam `x-forwarded-host`/`host` (atrás do túnel o `req.url` do standalone não é o domínio).
  - Logout revoga a sessão no Auth e apaga os cookies mesmo se o Auth falhar.
  - Agenda aparece desativada (F2, Google Agenda), como os outros itens "Em breve".
- **Validação:** `pnpm lint`, `format:check`, `typecheck`, `db:test` (631), `test:api` (169) e `pnpm --filter web build`; fluxo no navegador (Playwright) contra o Supabase local: `/clientes` sem sessão → `/entrar?para=/clientes`, login → volta para `/clientes` com cookie httpOnly, `/entrar` logado → `/inicio`, Sair → `/entrar` e `/inicio` volta a pedir login.
- **Pendências:** publicar pelo túnel para o M7 valer no domínio; recuperação de senha por e-mail (depende do SMTP).

### 08/12 — PR #22, passo 2: Início (E10)

- **O que mudou:** `/inicio` (`app/(juridico)/(app)/inicio`) como no protótipo: cabeçalho com saudação ("Bom dia/Boa tarde/Boa noite", fuso da conta) e Novo cliente; números de clientes, atendimentos abertos e tarefas de hoje pendentes (pelo `meta.total` das listas); "Tarefas de hoje" com caixa de marcar (concluir/reabrir), tipo, cliente e benefício, link para as atrasadas e "+ Nova tarefa"; "Últimos clientes" com iniciais, selo do benefício na cor cadastrada, origem e dia. Peças comuns em `_componentes/ui.tsx` (cabeçalho e painel de vidro, linha quase opaca, selos, avatar) e `_componentes/linha-tarefa.tsx`. API: `GET/POST/PATCH /atividades` passam a embutir `contato { id, nome }`, `negocio { id, servico }` e `autor { id, nome }` (aditivo; teste em `atividades-notas.test.ts`).
- **Decisões:** "Tarefas de hoje" conta só as pendentes de hoje; atrasadas aparecem como link à parte (como no protótipo, o número é do dia).
- **Validação:** lint, formatação, tipos, `test:api`, build; print da tela com dados fictícios no Supabase local.
- **Pendências:** —

### 08/12 — PR #22, passo 3: Clientes (E10)

- **O que mudou:** `/clientes` (lista em tabela como no protótipo: nome, telefone principal, benefícios, origem, responsável, última tarefa; busca por nome, telefone ou e-mail; filtros de origem, benefício e responsável; paginação de 25) e painel lateral "Novo cliente" (`?novo=1`, também aberto pelo Início): nome, telefones com principal e remoção, e-mail, origem, responsável, observações e "Abrir atendimento agora" (benefícios, funil, etapa e valor estimado). `/clientes/[id]`: cabeçalho com benefícios, "+ benefício", origem, responsável, Chamar no WhatsApp (`wa.me`), Registrar conversa (registro rápido), Editar (painel com dados e telefones: adicionar, remover, tornar principal); Dados; Tarefas pendentes com "+ Nova"; Atendimentos com etapa, status e valor; Histórico (Tudo/Tarefas/Notas) com campo de nota. Peças comuns: `campos.tsx`, `busca-cliente.tsx`, `nova-tarefa.tsx`, `novo-atendimento.tsx`, `escolha-funil.tsx`, `escolha-beneficios.tsx`, `historico.tsx`. API: `GET /api/v1/membros` (usuários da conta sob RLS, dono → admin → membro, usuário de sistema por último com `sistema: true`); `notas` embutem `autor { id, nome }`. Testes: `tests/membros.test.ts` (4).
- **Decisões:**
  - Benefício de interesse é benefício de atendimento (o core não guarda benefício no contato): no Novo cliente, os benefícios marcados abrem um atendimento cada; sem benefício marcado, abre um atendimento sem benefício; com "Abrir atendimento agora" desmarcado, nenhum.
  - Origem "Indicação" e "Outro" do protótipo viram `origem = manual` com `origemDetalhe`; a tela mostra o detalhe quando houver.
  - Registro rápido sem rota própria: grava tarefa de WhatsApp concluída com o resultado e, se houver próxima ação, tarefa nova para a data de retorno (9h).
  - Mensagens de erro da API aparecem com os rótulos do jurídico (contato → cliente etc.) na tela.
  - Usuário de sistema (o Bot) reconhecido pelo e-mail `bot@sistema.<slug>.local` do seed; fica fora da escolha de responsável.
  - Coluna "Última atividade" do protótipo mostra a data da última tarefa criada (`ultimaAtividade` da API).
- **Validação:** lint, formatação, tipos, `db:test` (631), `test:api` (173), build; no navegador: cadastro com telefone repetido (aviso no formulário), dois telefones com o segundo principal, benefício abrindo atendimento, registro rápido criando a tarefa de retorno, edição de e-mail e origem, nota, busca por trecho do telefone.
- **Pendências:** "Alterações" no histórico (auditoria ainda sem rota de leitura para a tela); campos do escritório (fora de escopo); triagem do bot na ficha entra no passo 6; "Importar" fica para depois.

### 08/12 — PR #22, passo 4: Atendimentos (E10)

- **O que mudou:** `/atendimentos` (`?funil=<id>`): cabeçalho com seletor de funil (lista com padrão e número de etapas, "Definir como padrão", atalho para Configurações), Kanban/Lista, busca por cliente, filtros de benefício e responsável, contagem "N de 9 etapas" e Novo atendimento. Kanban: uma coluna por etapa (bolinha cobalto para aberta, verde para ganha com selo "ganha"), cartões com cliente, benefício, valor e data; arrastar e soltar entre colunas (HTML5, atualização otimista e volta se a API recusar) e menu "Mover para" no cartão (teclado e celular); etapas perdidas ficam recolhidas à direita ("Desqualificado · 7") e aceitam soltar; "+ Adicionar" na coluna abre o atendimento já na etapa. `/atendimentos/[id]`: volta para o funil, cliente, benefício e status (em aberto / ganho / perdido com motivo), Marcar ganho, Marcar perdido (motivo da lista do protótipo + detalhe opcional, vai para `motivo_perda`), etapas do funil como botões (clique move), Detalhes (valor, data prevista, responsável, benefício, observações; salvam ao sair do campo), Cliente com WhatsApp, Tarefas do atendimento e Histórico (nota grava no atendimento e no cliente). `NovoAtendimento` ganhou busca de cliente e etapa inicial.
- **Decisões:**
  - Arrastar sem biblioteca nova (HTML5 drag and drop); o menu "Mover para" cobre teclado e toque.
  - Motivo da perda gravado como "Motivo: detalhe" em `motivo_perda` (lista fixa do protótipo; sem tabela de motivos no MVP).
  - O kanban carrega até 200 atendimentos por funil (limite da API); paginação por coluna fica para quando houver volume.
  - Criar, renomear e arquivar funil ficam em Configurações (passo 7); o seletor leva para lá.
- **Validação:** lint, formatação, tipos, `db:test` (631), `test:api` (173), build; no navegador: arrastar cartão de "Novo" para "Proposta" e conferir depois de recarregar, valor "2.500,50" salvo ao sair do campo, perda com motivo e detalhe, nota, ganho.
- **Pendências:** "lápis" para renomear rótulos e etapas direto no kanban (rótulos personalizados fora do MVP; etapas no passo 7); filtro de valor; movimentações no histórico (eventos `negocio.*` ainda sem rota de leitura).

### 08/12 — PR #22, passo 5: Tarefas (E10)

- **O que mudou:** `/tarefas` (`?aba=atrasadas|proximas|concluidas`, `?nova=1`): abas com contagem (Atrasadas em vermelho), filtro por tipo, painel "Nova tarefa" do protótipo (tipo, o que fazer, vencimento, cliente com busca, atendimento do cliente escolhido) e lista com tipo, título, cliente e atendimento, quem criou, benefício e vencimento ("hoje 14:00", "venceu 04/12"). Marcar/desmarcar é otimista em todas as listas (Início, fichas, Tarefas) e volta se a API recusar. Barra lateral mostra o número de tarefas pendentes de hoje. No Início, "tarefas atrasadas" passa a contar só as vencidas antes de hoje.
- **Decisões:**
  - As abas são repartidas pelo dia do vencimento no fuso da conta: Hoje = vence hoje (mesmo que a hora já tenha passado); Atrasadas = venceu antes de hoje; Próximas = depois de hoje e as sem data (no fim). As pendentes vêm numa consulta só (até 200) e as concluídas à parte (50 mais recentes).
  - Filtro e escolha de "Responsável" da tarefa ficam de fora: a tabela `atividade` não tem responsável (só `criado_por`). A tela mostra quem criou. Incluir responsável exige migration nova (pendência).
- **Validação:** lint, formatação, tipos, `db:test` (631), `test:api` (173), build; no navegador (fuso de São Paulo): nova ligação com cliente e atendimento escolhidos entra em Hoje; concluir move para Concluídas com "concluída hoje HH:MM".
- **Pendências:** responsável da tarefa (migration); editar tarefa pela tela (a API já tem `PATCH /atividades/:id`).

### 08/12 — PR #22, passo 6: Conversas (E10)

- **O que mudou:** `/conversas` (`?status=bot|humano|encerrada`, `?id=<conversa>`) no layout do protótipo: lista à esquerda (nome, hora, última mensagem e situação: "Bot · BPC · B2", "Precisa de humano · M4", "Com Jonas"), mensagens no meio separadas por dia (cliente à direita, bot e equipe à esquerda; mídia aparece como "[Áudio]" com a transcrição), triagem à direita (roteiro, passo, versão das regras, desfecho e motivo, campos extraídos, benefício, atendimento, aviso LGPD, link para a ficha). Botão "Assumir conversa": o bot para de responder e a pessoa vê "Abrir no WhatsApp". Lista e mensagens se atualizam a cada 10 s. No celular, lista e conversa em telas separadas. Barra lateral mostra quantas conversas o bot passou para a equipe sem ninguém assumir. Ficha do cliente ganha a seção "Triagem do bot" (some sem conversa ou sem o módulo).
- **API (módulo Atendimento, rotas próprias, regra 3):** `GET /atendimento/conversas` (`status`, `assumida`, `contatoId`, `busca`, paginação, ordem pela última mensagem), `GET /atendimento/conversas/:id` (com a triagem mais recente e o consentimento), `GET /atendimento/conversas/:id/mensagens` (da mais nova para a mais antiga), `POST /atendimento/conversas/:id/assumir`. Todas com o cliente do usuário logado, sob RLS; módulo inativo na conta = 403.
- **Banco:** migration nova `20261208120000_conversa_resumo.sql` com a view `conversa_resumo` (uma linha por conversa: nome do cliente, quem assumiu, última mensagem e triagem mais recente), `security_invoker` para valer a RLS de cada tabela; sem acesso para `anon`. Teste de cobertura novo: toda view em `public` precisa ser `security_invoker`.
- **Decisões:**
  - Assumir: `status = humano`, `assumida_por` = quem clicou, `assumida_em` = agora. Já assumida pela mesma pessoa: 200 sem mudar nada. Assumida por outra pessoa ou encerrada: 409. Conversa que o bot encaminhou (humano sem ninguém) pode ser assumida. A troca é condicional no UPDATE (duas pessoas ao mesmo tempo não assumem as duas). Auditoria pelo trigger que já existia em `conversa`.
  - Responder pelo CRM fica fora do MVP (precisa da rota de envio pela Evolution, E8): depois de assumir, a resposta vai pelo WhatsApp do escritório. O número aparece mascarado na conversa ("(96) 9••••-4567").
  - Rótulos dos campos da triagem vêm das chaves (`maeMoraJunto` → "Mãe mora junto"), com acento nas palavras comuns; roteiros com nome do seed da conta mestre.
- **Validação:** lint, formatação, tipos, `db:test` (635, com isolamento da view entre contas e `anon` sem acesso), `test:api` (186; testes novos em `tests/conversas.test.ts`: isolamento entre contas, filtros, 404 de outra conta, assumir, 409, módulo inativo), build; no navegador: lista, triagem, Assumir e seção da ficha.
- **Pendências:** responder pelo CRM (rota de envio, E8); devolver a conversa ao bot e encerrar pela tela; tempo real (hoje é atualização a cada 10 s).

### 08/12 — PR #22, passo 7: Configurações (E10)

- **O que mudou:** `/configuracoes` (`?secao=funis|membros|beneficios|conta`) no layout do protótipo, com o menu de seções à esquerda. **Funis e etapas:** escolher o funil, criar funil, renomear, definir como padrão, arquivar (o padrão não arquiva); etapas com nome editável no lugar (Enter salva, Esc desfaz), tipo (aberta/ganha/perdida), quantos atendimentos há em cada uma, reordenar arrastando ou pelas setas (teclado), "+ Nova etapa" até 9 e excluir só etapa vazia. **Membros:** tabela só de leitura (nome, e-mail, papel; Bot como "Sistema"). **Benefícios:** novo (nome e cor), renomear, trocar a cor, ativar/desativar e reordenar. **Conta:** nome e fuso horário (fusos do Brasil), slug só leitura; só o dono salva. As seções fora do escopo do MVP (Campos do escritório, Nomes no sistema, Integrações e chaves, Segurança) ficam no menu como "em breve".
- **API:** `GET /conta` (qualquer papel) e `PATCH /conta` `{ nome?, fusoHorario? }` (só dono: 403 para os outros; fuso validado pelo `Intl`; corpo estrito). Funis, etapas e benefícios usam as rotas que já existiam (T6).
- **Banco:** migration nova `20261208130000_auditoria_conta.sql`: trigger `trg_conta_auditoria` com a função `auditar_conta()` (uma linha por campo alterado, autor = quem alterou). A `auditar()` genérica não serve para `conta` (procura `conta_id`, e aqui a chave é o próprio `id`). Testes novos em `api-base.spec.ts` (auditoria do dono; admin não altera a conta).
- **Decisões:**
  - Tela só com as rotas que já existem: convidar, trocar papel e remover membro ficam para depois (Membros só leitura, como no plano aprovado). Slug não muda pela tela.
  - Mudar o tipo da etapa recarrega o kanban (o trigger muda o status dos atendimentos daquela etapa). Arquivar funil e excluir etapa pedem confirmação.
  - Qualquer papel mexe em funis, etapas e benefícios (é o que as policies permitem hoje); só a Conta é exclusiva do dono.
- **Validação:** lint, formatação, tipos, `db:test` (637), `test:api` (192; testes novos em `tests/conta.test.ts`: leitura por qualquer papel, dono altera com auditoria, membro 403, fuso inválido/corpo vazio/campo extra 400, outra conta intocada), build; no navegador: renomear e reordenar etapa, criar e excluir etapa, criar e desativar benefício, membros, trocar fuso (auditado). Imagem de `apps/web/Dockerfile` construída e testada (página `/entrar`, redirecionamento sem sessão e login respondendo); no sandbox o build precisou do contorno de proxy/CA, sem mudar o Dockerfile.
- **Pendências:** convites e papéis de membros; campos do escritório, nomes no sistema (lápis), chaves de API e segurança (fora do escopo do MVP); ver e restaurar funis arquivados; nomes de benefício repetidos não são barrados (a tabela não tem índice único).

### 08/12 — M7 fechado: dono entra pelo domínio (E7, sem PR)

- **O que mudou:** no PC do escritório, `git pull` com as telas do #22 e `setup.ps1`; o dono abriu `https://crm.colaresjur.com.br`, caiu em `/entrar` e entrou com o login dele. Critério da F0 cumprido.
- **Decisões:** M7 fechado com as pendências operacionais do E7 (backup agendado e testado, SMTP, monitor, BitLocker) seguindo em paralelo à F1.
- **Pendências:** recuperação de senha por e-mail (feita no #23); backup agendado e testado; monitor; BitLocker e PC sem suspender.

### 09/12 — PR #23: recuperação e troca de senha com e-mail pelo Resend (E7)

- **O que mudou:**
  - **Auth (`infra/local/docker-compose.yml`):** SMTP do GoTrue pelo Resend (`smtp.resend.com`, porta 465, usuário `resend`, senha `RESEND_API_KEY`); remetente `EMAIL_REMETENTE` e nome `EMAIL_NOME` do `.env`; `EMAIL_RESPONDER_PARA` opcional vira o cabeçalho Reply-To (`GOTRUE_SMTP_HEADERS`, montado no entrypoint só quando há valor); `GOTRUE_SITE_URL` e `GOTRUE_URI_ALLOW_LIST` a partir de `DOMINIO_CRM` (obrigatório, sem domínio fixo no compose); `GOTRUE_MAILER_OTP_EXP=3600` (link de 1 hora, uso único); `GOTRUE_PASSWORD_MIN_LENGTH=6`; assunto "Criar uma senha nova" e modelo em português em `apps/web/public/emails/recuperar-senha.html`, que o Auth busca em `http://app:3000/emails/recuperar-senha.html` (o `Dockerfile` passa a copiar `public/`; o middleware deixa `/emails/` passar). O mesmo modelo vale no Supabase local (`supabase/config.jsonc`). As variáveis `SMTP_*` antigas saem do `.env.example`.
  - **`.env.example` e `setup.ps1`:** `RESEND_API_KEY`, `EMAIL_REMETENTE` (padrão `naoresponda@colaresjur.com.br`), `EMAIL_NOME` (padrão `ColaresJur`) e `EMAIL_RESPONDER_PARA`. O setup acrescenta ao `.env` as variáveis do modelo que faltarem (função `Completar-Env`, sem mexer nas que existem), falha se `DOMINIO_CRM` estiver vazio, avisa em amarelo sem falhar quando `RESEND_API_KEY` está vazia (recuperação por e-mail desligada) e a senha provisória do dono passa a cumprir a regra nova (`Nova-Senha`: 12 caracteres, 2 especiais).
  - **Plano B:** `infra/local/redefinir-senha.ps1` versionado — procura o id de `COLARESJUR_DONO_EMAIL` em `auth.users` pelo `db/psql.sh`, grava uma senha gerada pela regra nova pela API admin do Auth (service key do `.env`), registra a troca em `registro_auditoria` (sem a senha) e mostra a senha uma vez. `-Email` para outro usuário.
  - **API (pelo servidor, padrão do login do #22, cookie httpOnly, navegador sem chave anon):** `POST /api/v1/auth/esqueci-senha` `{ email }` responde sempre igual (200, mesma mensagem, exista ou não o e-mail) e pede o envio ao Auth sem esperar (o tempo de resposta também não denuncia); limite de 10 por IP a cada 15 min e 3 por e-mail por hora (429). `POST /api/v1/auth/redefinir-senha` `{ token, senha, confirmacao }` confere o `token_hash` do link, troca a senha, já deixa a pessoa logada e encerra as outras sessões; link vencido ou usado = 400 no campo `token`; limite de 10 por IP a cada 15 min. `POST /api/v1/auth/trocar-senha` `{ senhaAtual, senha, confirmacao }` (logado) confere a senha atual numa sessão à parte, troca com a sessão do usuário (a atual continua, as outras caem); senha atual errada = 400 no campo `senhaAtual` (não 401, para a tela não mandar para o login); limite de 5 por usuário a cada 15 min. Troca (pelo link ou logado) grava `registro_auditoria` (`entidade = usuario`, `campo = senha`, sem valores). Limites em memória (`lib/api/limite.ts`; IP de `cf-connecting-ip`).
  - **Telas:** link "Esqueci minha senha" em `/entrar`; `/esqueci-senha` (e-mail; mensagem neutra depois de enviar); `/redefinir-senha?token=…` (senha nova duas vezes, regra na tela; link vencido mostra "Pedir link novo"); Configurações > **Segurança** com Trocar senha (senha atual + nova duas vezes). Regra de senha num schema só (`apps/web/lib/senha.ts`) usado pelos formulários e pelas rotas.
  - **README do `infra/local`:** passo 10 para leigo, em PowerShell (conta no Resend, domínio com os registros DNS na Cloudflare, chave no `.env`, teste); plano B "Esqueci a senha do dono e o e-mail não chega"; aviso da atualização de 09/12.
- **Decisões:**
  - Resend como SMTP do Auth (plano grátis, domínio verificado pelos registros DNS na Cloudflare).
  - Senha: mínimo 6 caracteres e pelo menos 1 caractere especial (qualquer caractere que não seja letra, número ou espaço), por decisão do dono; o Auth só garante o mínimo de 6, a regra completa é do app (mesmo schema Zod na tela e no servidor). Máximo de 72 bytes (limite do bcrypt do Auth).
  - Domínio e remetente só pelo `.env`, nada fixo no código, pensando na F5: o produto terá domínio próprio como padrão, e o domínio do cliente fica opcional via Cloudflare for SaaS.
  - Link do e-mail leva o `token_hash` para uma página do app (e não para o Auth): a troca acontece pelo servidor e o link só é gasto quando a pessoa salva a senha nova (antivírus que "abre" links não queima o token).
  - Depois de redefinir pelo link, a pessoa já entra logada; as outras sessões caem. Na troca logada, só a sessão atual continua.
- **Validação:** `pnpm lint`, `format:check`, `typecheck`, `db:test` (637), `test:api` (209; 17 novos em `tests/senha.test.ts`: regra e confirmação, resposta neutra para e-mail existente e inexistente, campo a mais, limite por e-mail e por IP, token inválido e de uso único, troca pelo link com auditoria sem a senha e queda das outras sessões, mesma senha, senha atual errada, sessão atual mantida, limite por usuário) e `pnpm --filter web build`. Imagem do `apps/web/Dockerfile` construída (no sandbox com o contorno de proxy/CA, sem mudar o Dockerfile) e a pilha do `docker-compose.yml` (db, auth, rest, kong, app) testada de ponta a ponta com um Mailpit no lugar do Resend (só neste teste): e-mail em português com remetente, nome e Reply-To do `.env`, link com o `DOMINIO_CRM`, e-mail inexistente sem envio, redefinição pelo link, troca logada e os comandos SQL/API do `redefinir-senha.ps1`. Telas conferidas no navegador. Os scripts PowerShell (`setup.ps1`, `comum.ps1`, `redefinir-senha.ps1`) não rodaram no sandbox: conferir no PC.
- **Pendências:**
  - **Antes do `git pull` no PC:** apagar ou renomear o `infra\local\redefinir-senha.ps1` não versionado que o dono criou à mão (senão o `git pull` para com "untracked working tree files would be overwritten"); o comando está no README, seção "Atualizar o sistema".
  - Criar a conta no Resend, verificar `colaresjur.com.br` (DNS na Cloudflare), colar `RESEND_API_KEY` no `.env` e rodar `setup.ps1` (README, passo 10); testar o "Esqueci minha senha" pelo domínio.
  - Rodar `setup.ps1` e `redefinir-senha.ps1` no Windows (não testados no sandbox).
  - Limites de tentativas em memória: valem para um processo só (o piloto); com mais de uma instância, levar para o banco ou Redis.
  - O Auth também limita logins por IP, e todas as chamadas chegam do app (mesmo IP): com muitos usuários, rever (`GOTRUE_RATE_LIMIT_*` ou repassar o IP).
  - E-mails de convite e troca de e-mail (quando houver convite de membros).

### 08/12 — PR #24: healthcheck do n8n (E7)

- **O que mudou:** o contêiner `crm-n8n-1` aparecia `unhealthy` desde a primeira instalação (#19, #21), mas o n8n funcionava: `http://localhost:15678/healthz` no PC respondeu `{"status":"ok"}`. O teste de saúde usava `wget` em `localhost`; dentro do contêiner `localhost` pode resolver para o IPv6 (`::1`), onde o n8n não escuta (`N8N_LISTEN_ADDRESS=0.0.0.0`), ou o `wget` pode faltar na imagem. Agora o teste usa o `node` da própria imagem em `127.0.0.1`.
- **Decisões:** —
- **Pendências:** no PC, `git pull` + `setup.ps1 -SemBuild` e conferir `crm-n8n-1` como `healthy`.

### 08/12 — PR #25: início automático, backup às 18h, alertas e monitor de disponibilidade (E7)

- **O que mudou:**
  - `infra/local/iniciar.ps1`: sobe o CRM depois do login no Windows. Abre o Docker Desktop se preciso, espera até 10 minutos e roda `docker compose up -d` sem montar imagens (perfis do `COMPOSE_PROFILES`, túnel incluído). `-Registrar` cria a tarefa "CRM ColaresJur - iniciar" (ao fazer logon, 1 minuto de atraso). Histórico em `C:\CRM-backups\iniciar.log`.
  - `backup.ps1`: horário padrão da tarefa diária passa de 03:00 para **18:00** (pedido do dono; o PC fica ligado no expediente). Falha manda e-mail.
  - `comum.ps1`: `Enviar-Alerta` manda e-mail pela API do Resend (`RESEND_API_KEY`, `EMAIL_REMETENTE`, `EMAIL_NOME`) para `ALERTA_EMAIL` (novo no `.env.example`). Sem chave ou destinatário, só avisa na tela; nunca derruba o script.
  - Monitor de disponibilidade fora do PC: `.github/workflows/monitor.yml` (a cada 10 minutos e manual) roda `infra/monitor/verificar.sh`, que abre `https://crm.colaresjur.com.br/entrar` até 3 vezes e guarda o último estado no cache do Actions. E-mail pelo Resend só quando muda: "CRM fora do ar" e "CRM voltou". Precisa dos segredos do repositório `RESEND_API_KEY` e `ALERTA_EMAIL`.
  - README do `infra/local`: passo 7 com o `iniciar.ps1`, passo 9 com 18:00 e passo 11 (alertas e monitor).
  - No PC (sem PR): o projeto antigo `crmcore` (Supabase do `supabase start`, contêineres `supabase_*_crmcore`, imagens `public.ecr.aws/supabase/*`, portas 54321 a 54327; o `supabase_vector_crmcore` reiniciava sem parar) foi **parado** pelo Docker Desktop, sem apagar nada. O projeto do servidor é o `crm` (contêineres `crm-*-1`, portas 13000/154xx/15678/18080).
- **Decisões:** backup diário às 18:00; monitor no GitHub Actions (repositório público: minutos grátis) para usar o Resend que já existe; alertas só na mudança de estado; o e-mail de alerta fica em segredo do repositório, não no código.
- **Pendências:** cadastrar os segredos `RESEND_API_KEY` e `ALERTA_EMAIL` no GitHub; no PC, `git pull`, `iniciar.ps1 -Registrar`, `backup.ps1 -Registrar` e um backup de teste; ligar "Start Docker Desktop when you sign in" no Docker Desktop; o monitor só vê se a tela de entrar abre (banco fora do ar não é detectado; rota de saúde no app fica para depois); o cron do GitHub pode atrasar alguns minutos.

### 09/12 — PR #26: bot de triagem no WhatsApp (E8, M8)

- **O que mudou:**
  - **Motor de diálogo em `packages/juridico`** (novo pacote `@crmcore/juridico`, sem I/O): `passos`, `dialogo` (antes `conversa.ts` da demo), `interpretar` e `palavras-chave` saíram de `apps/demo-triagem` e agora rodam passo a passo com o estado em JSON (`iniciarDialogo`/`responderDialogo`); a demo usa o mesmo motor (`conversar`) sem duplicar lógica. `bot.ts` cuida do que é só do WhatsApp (nome pelo perfil ou perguntado, primeira mensagem que já diz o assunto, mídia, mensagem depois do desfecho, passar para a equipe); `crm.ts` traduz a leitura do motor para o CRM (roteiro, benefício, etapa do resultado, motivo legível, campos, resumo, retorno em dias); `ia.ts` monta o pedido de extração da IA e converte a resposta no texto que o motor entende, e mascara CPF. Desfecho sempre pelo `packages/regras` (regra 5). Testes: 222 no pacote (inclui os da demo movidos e o passo a passo igual à conversa inteira).
  - **Todos os textos do bot** em `packages/juridico/src/triagem/mensagens.ts` (aprovados pelo dono no mesmo dia, ver "Ajustes do dono" abaixo). Novos para o WhatsApp (`WHATSAPP`): pedir o nome, pedir de novo, "Prazer, {nome}!", áudio sem chave do Groq, áudio não entendido, foto/documento recebido, mensagem depois do desfecho e erro interno. Na demo ficaram só os textos da simulação.
  - **Banco:** tabela `estado_bot` (estado do motor por conversa e até onde já leu; RLS, leitura só admin/dono) e funções `bot_atendimento_*` (só `service_role`): contexto pela instância do canal, receber mensagem (contato novo cria contato e telefone; número que já é cliente ou bot desligado abre a conversa com a equipe; conversa encerrada volta para a equipe; idempotente pelo id da mensagem), iniciar triagem (atendimento na 1ª etapa do funil padrão, benefício), salvar estado, dar nome ao contato criado pelo bot, passar para a equipe, guardar dado sensível (pgcrypto, auditoria sem o valor) e concluir (resultado e motivo, etapa Qualificado/Desqualificado com motivo de perda, tarefa de retorno às 9h no fuso da conta, laudo cifrado). Autor sempre o usuário de sistema Bot (regra 8).
  - **App (`apps/web/lib/bot`, rota `/api/interno/whatsapp`):** lê o webhook (ignora grupos, status, canais, mensagens próprias, reações e edições; resolve endereço LID), confere o segredo em tempo constante, responde 404 se o pedido vier pelo túnel da Cloudflare (rota e middleware), descarta a mesma mensagem repetida, limita 20 mensagens por minuto e 300 por dia por número, espera `BOT_ESPERA_SEGUNDOS` (padrão 4) para juntar mensagens seguidas, responde uma conversa por vez, mostra "digitando..." pela Evolution e confere antes de cada balão se ninguém assumiu. CPF digitado vira `[CPF]` na conversa e vai cifrado para `dado_sensivel`; laudo só cifrado, nunca no estado nem nos campos. Com `GROQ_API_KEY`, transcreve áudio (Whisper) e, quando as palavras-chave não entendem, pede à IA só o valor (data, valor, sim/não, número, opção), que o motor lê de novo. Erro em qualquer passo: avisa a pessoa, passa a conversa para a equipe e o bot não fala mais nela. Logs só com ids e os 4 últimos dígitos do número.
  - **Infra:** `docker-compose.yml` com o webhook global da Evolution (`MESSAGES_UPSERT` para `http://app:3000/api/interno/whatsapp?segredo=...`) e as variáveis do bot no app; `.env.example` com `BOT_ATIVO=false`, `BOT_WEBHOOK_SEGREDO` e `DADOS_SENSIVEIS_CHAVE` (gerados), `BOT_ESPERA_SEGUNDOS`, `GROQ_API_KEY`, `GROQ_MODELO` e `EVOLUTION_INSTANCIA=colaresjur`; `setup.ps1` gera os segredos, lê o número conectado na Evolution para o seed cadastrar o canal, liga o webhook na instância e avisa em amarelo sem Groq ou com o bot desligado; **`conectar-whatsapp.ps1` versionado** (cria a instância, mostra o QR Code, grava número e instância no `.env`, liga o webhook); README com o passo 12 (chave do Groq, ligar e desligar o bot).
  - Testes do banco (`packages/db/tests/bot.spec.ts`) e do app (`apps/web/tests/bot-whatsapp.test.ts`, com Evolution e Groq falsos: conversa inteira do BPC sem laudo até a tarefa de retorno, nome, mensagens seguidas, idempotência, cliente antigo, bot desligado, Assumir no meio das respostas, limite, CPF, áudio com e sem Groq, IA, erro da Evolution, rota e middleware). Imagem do Dockerfile montada e testada (rota pelo túnel 404, sem segredo 401).
- **Decisões:**
  - Mensagem vai direto da Evolution para o app, sem n8n, por rota interna protegida por segredo do `.env` e fora do túnel.
  - Sem lista de teste: atende quem mandar mensagem, mas só com `BOT_ATIVO=true` (padrão `false`). Desligado, registra e mostra em Conversas (status `humano`) sem responder.
  - Bot só atende contato novo; cliente da conta e conversa assumida ou passada para a equipe: bot calado.
  - Mesmo roteiro da demo, motor único em `packages/juridico`; IA Groq só extrai valor de texto livre e transcreve áudio; sem chave, só palavras-chave e pedido para escrever.
  - Desfecho no CRM: reunião → etapa Qualificado; desqualificado (e orientar empresa) → Desqualificado com motivo de perda; humano e erro → fica na etapa e vai para a equipe. Tarefa de retorno às 9h do fuso da conta (ex.: sem laudo, 60 dias).
  - Depois do desfecho, a primeira mensagem recebe o aviso "uma pessoa da equipe vai responder" e a conversa passa para a equipe.
  - Consentimento LGPD registrado quando a pessoa responde depois de ver o aviso (versão `2026-12-09`).
  - Webhook global (compose) e da instância (setup) ligados juntos; a repetida é descartada pelo id.
  - Espera, fila e limite em memória: o piloto roda um processo só do app. Mensagem que chegar com o app parado é respondida junto com a próxima da pessoa.
  - Conta e Bot vêm do canal da instância configurada no servidor (`EVOLUTION_INSTANCIA`), nunca do corpo da mensagem (regra 4).
- **Ajustes do dono (09/12, mesmo PR):**
  - **Textos aprovados.** Cabeçalho de `mensagens.ts` marcado como APROVADO em 09/12, exceto os de "não entendi" (seguem como na demo). A assistente se chama **Deyzi** e se apresenta como assistente virtual: "Olá! Eu sou a Deyzi, assistente virtual da {escritório}. Que bom que você chamou." O aviso LGPD ganhou "Se quiser que a gente apague seus dados, é só pedir." Todos os agradecimentos viraram "Obrigada" (a Deyzi fala no feminino); "Que bênção!" virou "Que notícia boa!" (nenhuma referência religiosa; teste confere em todos os textos). BPC sem laudo termina com "Daqui a uns 2 meses a gente volta a falar com você para seguir com o pedido, já com o laudo em mãos, combinado?", com tarefa de retorno em 60 dias. WhatsApp: áudio não entendido, foto/documento, mensagem depois do resultado e erro com os textos do dono. A demo usa o mesmo arquivo; só os textos da simulação ficam em `apps/demo-triagem/src/mensagens.ts`.
  - **Nome do escritório por conta:** coluna `canal_whatsapp.nome_escritorio` (migration `20261209175859_canal_nome_escritorio.sql`, Drizzle); o bot usa ela e, vazia, o nome da conta. O seed da conta mestre grava "Colares Assessoria Jurídica" só quando está vazia (não troca o que alguém editou). Na demo o nome fica em `apps/demo-triagem/src/config.ts`.
  - **Lead na primeira mensagem:** todo contato novo que manda mensagem vira cliente já na primeira mensagem, com o bot ligado ou não: nome do perfil do WhatsApp, telefone, origem `whatsapp` com detalhe "WhatsApp (tráfego pago)" (nova opção de origem na tela do cliente). A origem não muda mais para `bot:<roteiro>` quando o assunto aparece.
  - **Funil e etapas:** conferidos no seed. O funil Comercial (padrão) é o funil dos benefícios; o atendimento abre nele com o benefício (Salário-maternidade ou BPC/LOAS), que é o que marca o benefício no cliente. Durante a triagem e se a pessoa abandonar: "Triagem pelo bot". Faltava a etapa para a equipe: **criada "Com a equipe"** (aberta, logo depois de "Triagem pelo bot"), de forma idempotente no seed. Resultado: reunião → "Qualificado" (para o advogado); humano → "Com a equipe"; desqualificado → "Desqualificado" (perdido) com o motivo do desfecho como motivo da perda. Resumo da triagem em nota e motivo em `triagem.motivo_desfecho` e no campo `motivo_resultado` em todos os casos.
  - **Abandono no meio:** além das respostas já fechadas, entram nos campos da triagem as respostas parciais da família (B1) e da renda por partes (B2a), marcadas "(incompleto)".
- **Pendências:**
  - **No PC, antes do `git pull`: renomear o `conectar-whatsapp.ps1` criado à mão** (`Rename-Item C:\crm-core\infra\local\conectar-whatsapp.ps1 conectar-whatsapp-antigo.ps1`); agora ele vem do repositório com o mesmo nome e o `git pull` para se o antigo estiver lá. Depois: `git pull`, `setup.ps1` (monta a imagem nova) e conferir em verde "Webhook ligado".
  - Colar a `GROQ_API_KEY` e ligar `BOT_ATIVO=true` (README, passo 12) e testar de um número que não é cliente. Aí fecha o M8.
  - Textos fora da lista aprovada em 09/12, mantidos e marcados no cabeçalho para confirmar: áudio sem a chave do Groq ("Por enquanto eu ainda não consigo ouvir áudios." / "Pode me mandar a resposta escrita, por favor?"), o 2º balão do pedido de nome ("Antes de começar, como posso te chamar?") e "Prazer, {nome}!".
  - Trocar o nome do escritório de uma conta: por enquanto só no Studio (tabela `canal_whatsapp`, coluna `nome_escritorio`); tela em Configurações fica para depois.
  - Guardar no cofre o `.env` com a `DADOS_SENSIVEIS_CHAVE` nova (perder = não abrir CPF e laudo).
  - Os scripts PowerShell novos (`conectar-whatsapp.ps1`, trechos do `setup.ps1` e do `comum.ps1`) não rodaram num Windows nesta sessão: conferir na primeira execução no PC.
  - Fora deste PR: a equipe responder pelo CRM (por enquanto responde pelo próprio WhatsApp depois de Assumir); tela para ver CPF e laudo cifrados.

### 09/12 — PR #27: ajustes da Deyzi e erro 524 no domínio (E8, E7)

- **O que mudou:**
  - Bot no ar desde 09/12 à tarde (primeiro teste do dono funcionou). Ajustes pedidos depois do teste: a 1ª mensagem agora é a saudação com as opções no mesmo balão ("Olá! Eu sou a Deyzi, assistente virtual da Colares Assessoria Jurídica." + "Como posso te ajudar? Me responde com o número:" + 1/2); o aviso LGPD vem no balão seguinte e ficou curto ("Suas informações ficam só com a nossa equipe, com sigilo (LGPD). Se quiser que a gente apague seus dados, é só pedir."). Versão do aviso: `2026-12-09.2`. A resposta "1" ou "2" à 1ª mensagem passa a valer como escolha do assunto.
  - Erro 524 em `crm.colaresjur.com.br` (lentidão e tempo esgotado) com o app rápido no PC: depois do `setup.ps1` com build, o app é recriado e o cloudflared continua com conexões abertas para o contêiner antigo. O `setup.ps1` agora reinicia o `cloudflared` depois de subir tudo (quando o túnel está ligado).
- **Decisões:** textos da abertura e do aviso LGPD (dono, 09/12).
- **Pendências:** próxima sprint: mensagem final da triagem mais chamativa (ex.: "Você pode ter direito ao salário-maternidade!") já seguida das opções de agenda; funis separados por benefício (Salário-maternidade e BPC/LOAS) pedidos pelo dono, hoje o bot usa o Comercial com o benefício marcado.

### 09/12 — PR #28: correção da abertura do bot e registro do dia (E8, E7)

- **O que mudou:** o #27 foi mesclado com um teste falhando (erro de quem fez o merge: o CI ainda não tinha terminado). O `bot.ts` montava a abertura cortando o `inicio()` por posição; com a saudação e as opções juntas no 1º balão, o caminho "assunto já na 1ª mensagem" e o caminho "depois do nome" perdiam o aviso LGPD. Agora a abertura é montada por partes (saudação ou "Prazer, {nome}!", aviso LGPD, pergunta ou 1ª pergunta do fluxo). Teste do diálogo ajustado para 2 balões. **Entre o merge do #27 e o deste PR o código do main ficou com esse erro; o PC do dono só pega a correção no próximo `git pull` + `setup.ps1`.**
- **Registro do que foi feito fora de PR (08/12 noite e 09/12):**
  - PC: `git pull`, `iniciar.ps1 -Registrar` e `backup.ps1 -Registrar` (18:00) feitos pelo dono; backup de teste ok em `C:\CRM-backups\2026-12-08_2359` (1,5 MB). `crm-n8n-1` confirmado `healthy` depois do #24.
  - Projeto antigo `crmcore`: parado pelo dono com `docker update --restart=no` + `docker stop` nos contêineres `*_crmcore` (o "parar" do Docker Desktop travava por causa do `supabase_vector_crmcore` reiniciando). Nada apagado.
  - Segredos `RESEND_API_KEY` e `ALERTA_EMAIL` cadastrados pelo dono no GitHub; 1ª rodada manual do monitor ok (CRM no ar, nenhum e-mail).
  - WhatsApp: número exclusivo do bot (tráfego pago), no WhatsApp Business do celular do dono, conectado na Evolution em 09/12 00:05 (instância `colaresjur`, script local `conectar-whatsapp.ps1`, depois versionado no #26).
  - Groq: conta criada pelo dono; `GROQ_API_KEY` no `.env` do PC (conferida sem exibir).
  - Bot: #26 mesclado, `BOT_ATIVO=true`, 1º teste do dono ok (M8). Erro 524 no domínio resolvido com `docker restart crm-cloudflared-1` (causa e correção no #27).
  - Sessões do Claude Code interrompidas a pedido do dono para economizar o limite semanal de uso (renova sex., 11/12, 10:00).
- **Decisões:** —
- **Pendências:** dono: `git pull` + `setup.ps1` para pegar #27/#28; confirmar "Start Docker Desktop when you sign in" e `powercfg` (PC sem dormir); trocar o token do túnel e a chave do Resend (passaram pelo chat); `.env.senha-dono.txt` no PC guarda a senha gerada em 08/12, conferir se ainda vale; BitLocker; atualizar a imagem do cloudflared (2025.11.1 "Unsupported"); funis separados por benefício; mensagem final chamativa com agenda; rota de saúde no app para o monitor ver o banco.

### 09/12 — PR #29: origem do lead por anúncio, "Jornada" e triagem legível (E8, E10)

- **O que mudou (pedidos do dono após os primeiros testes reais):**
  - **Origem do lead:** o bot lê a 1ª mensagem. Quem chega por anúncio do Meta (Click-to-WhatsApp) traz no `contextInfo` o `externalAdReply` e/ou `conversionSource` de anúncio: origem **Meta Ads (tráfego pago)**; sem isso, **WhatsApp (orgânico)** (`veioDeAnuncio` em `apps/web/lib/bot/evolution.ts`, `origemDoLead` em `packages/juridico`). As duas viram opções na tela do cliente. A origem é gravada só na criação do contato (1ª mensagem).
  - **"Atendimentos" vira "Jornada"** na barra lateral, no título da tela e na ficha; no Início, "Atendimentos abertos" vira "Em andamento na jornada" (o endereço continua `/atendimentos`).
  - **Triagem legível:** sai a linha técnica "roteiro · regras 0.4.0 · passo M7b" (fica só o benefício e a hora), sai o selo "Regras" em Conversas, sai da tela o código do motor no fim do motivo ("(licenca_ja_recebida)"; no banco ele continua, para relatórios) e os campos ganham rótulos em português ("Filho com até 5 anos", "Já trabalhou de carteira assinada", ...).
  - **Resultado no lugar de "Bot conduzindo":** triagem concluída mostra **Qualificado** (antes "Reunião"), **Desqualificado** ou **Com a equipe** na lista e no cabeçalho de Conversas; o passo interno (M7b...) some da lista.
- **Decisões:** origem por anúncio detectada na mensagem; "Jornada" no lugar de "Atendimentos"; selos do resultado da triagem: Qualificado, Desqualificado, Com a equipe (dono, 09/12).
- **Pendências:** nova aba do CRM abrindo como janela (dono confirmou que o CRM abre com barra de endereço; falta reproduzir); frases de abertura por campanha para saber de qual anúncio veio cada lead e, depois, pixel; guardar o id/título do anúncio no lead; Magic UI e melhorias visuais (pedido do dono; precisa de instalação de pacotes: fazer numa sessão do Claude Code depois que o limite semanal renovar, sex., 11/12); funis separados por benefício; mensagem final chamativa com agenda.

### 09/12 — PR #30: novo visual soft UI, 1ª etapa (E10)

- **O que mudou:** proposta visual aprovada pelo dono em 09/12 (board "Proposta visual · Início (soft UI)" no canvas de protótipos, a partir de 3 referências dele), aplicada pelo tema, sem pacote novo: fundo `#e9eef6`, cantos maiores (`--radius` 1rem), superfícies "saltadas" com sombra dupla (a utilidade `glass` e o `Card` padrão passam a usar `--glass-shadow`), campos "afundados" (`Input`/`Textarea` com `--afundado-shadow`), gradiente da marca cobalto → `#2f7bf0` (`gradiente-marca`, `--primary-2`, `--marca-shadow`) no botão principal, no item ativo da barra lateral, no logo e no 1º número do Início. Modo escuro com sombras próprias.
- **Decisões:** visual soft UI claro com o cobalto da marca; gradiente só no cobalto; cores de status só nos selos (dono, 09/12).
- **Pendências (2ª etapa, sessão do Claude Code depois do limite semanal):** gráficos do Início (leads da semana por origem, anel de qualificados, barras da Jornada), que precisam de rotas de dados; ícones em pastilha na barra lateral; revisar tela por tela; Magic UI para micro-animações.

### 11/12 — PR #31: vidro líquido em CSS e listas limpas (E10)

- **O que mudou:** pedido do dono em 11/12, a partir do protótipo "Proposta Liquid Glass" do canvas (aprovado em 10/12). Vidro líquido simulado em CSS, sem pacote novo: utilitários `vidro` (vidro claro com brilho que segue o ponteiro e refração pelo filtro SVG `#vidro-refracao`, que só Chrome/Edge aplicam; nos outros fica o desfoque), `vidro-marca` (vidro com o gradiente cobalto), `vidro-forte` (janelas com texto, contraste AA) e `mola` (curva com leve passagem do ponto). Aplicado no botão principal (afunda com mola ao apertar), no item ativo da barra lateral, nas buscas de Clientes e Jornada, nas janelas (`Dialog`, entrada com mola) e nas abas de Tarefas, Histórico e Kanban/Lista, com o componente novo `AbasVidro` (lente que desliza até a aba escolhida e estica no trajeto). `FiltroVidro` no layout do jurídico guarda o filtro SVG e o ouvinte do ponteiro. Respeita "reduzir movimento" do sistema. Listas (Últimos clientes, tarefas, fichas): a linha deixa de ter fundo e borda de campo, que pareciam botões apertados, e vira lista com divisória fina e destaque leve ao passar o mouse.
- **Decisões:** vidro líquido em CSS agora; a biblioteca WebGL (`@ui-sdk/react`, beta) entra depois só nas abas, com o CSS como plano B (opção híbrida, dono, 11/12).
- **Pendências:** instalar a biblioteca WebGL e trocar as abas (precisa de rede para o npm: PC do escritório ou sessão do Claude Code); interruptor de vidro quando houver um na tela (ex.: ligar/desligar a Deyzi); logo do cliente em Configurações (próximo PR); chip de status da triagem na lista do Início (precisa de dado na rota de clientes).

### 11/12 — PR #32: logo do escritório em Configurações (E10)

- **O que mudou:** pedido do dono em 11/12. Coluna nova `conta.logo` (migration `20261211120000_conta_logo`, com snapshot do Drizzle) e regras em SQL (`20261211120100_conta_logo_regras`): constraint `conta_logo_formato` (só data URL de PNG, JPEG ou WebP, até 300 mil caracteres) e `auditar_conta()` refeita para gravar na auditoria só o resumo da logo (md5 e tamanho), não a imagem. `GET`/`PATCH /api/v1/conta` com `logo` (null remove; só o dono troca). Configurações > Conta ganha "Logo do escritório" com prévia, Enviar/Trocar e Remover: o navegador reduz a imagem para até 256 px em WebP antes de enviar (SVG vira imagem comum). A barra lateral mostra a logo no topo, no lugar do quadrado com a inicial. Testes da API e da constraint em `apps/web/tests/conta.test.ts`.
- **Decisões:** logo guardada no banco, na linha da conta, porque o servidor local não tem o Storage do Supabase; SVG não é aceito como arquivo guardado (dono, 11/12).
- **Pendências:** rodar `setup.ps1` no PC para aplicar as migrations novas.

### 11/12 — PR #33: visual igual ao canvas, nota da triagem legível e abas de Conversas (E10, E8)

- **O que mudou:** o dono viu o PR #31 no ar e achou diferente da prancha aprovada. Valores copiados 1:1 do canvas "Proposta Liquid Glass": vidro claro com 14% de branco e desfoque de 3 px (era 32% e 6 px), vidro azul com gradiente 78% → 62% (era 90% → 78%) e o mesmo brilho e sombra do vidro claro, distorção 18 (era 14), cards em soft UI do canvas (fundo `#eef2f8`, sombra dupla 9/20 px, cantos de 22 px, sem borda) e campos afundados com sombra 4/9 px. Abas de Conversas (Todas, Bot…) passam para o `AbasVidro` (opção `cheia`), com o mesmo formato por fora e por dentro. Nota que a Deyzi grava ao fim da triagem: rótulos em português (`ROTULOS_CAMPOS_TRIAGEM` e `rotuloCampoTriagem`, agora em `packages/juridico` e usados também pela tela), cabeçalho "Triagem da Deyzi: <benefício>", motivo sem o código interno e versão das regras numa linha própria no fim.
- **Decisões:** o app segue a prancha do canvas como fonte da verdade do visual (dono, 11/12). Um vidro "tela toda" com fundo colorido fica para outra prancha, se o dono quiser.
- **Pendências:** notas antigas continuam com o texto anterior (só triagens novas saem corrigidas); rodar `git pull` e `setup.ps1` no PC.

### 11/12 — PR #34: menu lateral igual ao canvas (E10)

- **O que mudou:** comparação do site no ar com a prancha "Proposta Liquid Glass" (print das duas). Itens do menu com 44 px de altura, cantos de 14 px e o ícone numa caixinha saltada de 28 px (no item ativo, caixinha translúcida sobre o vidro azul); contador de Conversas em pílula laranja. Sai o brilho que seguia o mouse (mancha branca no item ativo, que não existe na prancha); `FiltroVidro` fica só com o filtro SVG de refração. Variável nova `--saltado-pequeno`.
- **Decisões:** nenhuma nova (segue a decisão de 11/12: prancha do canvas é a referência).
- **Pendências:** conferir no ar, depois do `setup.ps1`, item ativo e card azul do Início.

### 13/12 — PR #35: documentação atualizada com as decisões de 10/12 a 13/12 (J0)

- **O que mudou:** só documentação. `docs/core/` (tese, feature list, schema, policies, migrations, endpoints) ganha no topo um bloco "Estado em 13/12/2026" com o que já existe e o que mudou; a tese ganha a seção "Modelo de entrega". `docs/planejamento/` ganha a "Revisão 13/12" (marcos M7 e M8 feitos, M9 em andamento, épico E19 WhatsApp oficial, F3 detalhada). `docs/alinhamento.md` e `docs/roteiros.md` com notas de estado.
- **Decisões:**
  - Consultoria de automação: implantação única + pacotes de horas, sem mensalidade por usuário; independência e transparência; o ideal é o cliente sair logo após a implantação.
  - Uma instância por cliente; monitoramento da frota de fora, sem ficar no caminho dos dados.
  - Consultoria vira Tech Provider da Meta: cliente dono da conta e do número, pagando a Meta direto; Conector usado só na implantação; webhook direto para a instância; CRM do cliente segue operando sozinho se ele sair (compromisso de manter o app ativo em contrato).
  - Dois produtos de WhatsApp escolhidos na implantação (oficial ou Evolution, nomes comerciais a definir); motor fixo no servidor; Evolution com termo de ciência.
  - Guardrails de uso no código e no contrato.
  - F3: fontes plugáveis (DJEN, DataJud, Infosimples, manual); n8n agenda e TypeScript decide, sem Python; Meu INSS sem API pública, requerimento INSS como peça própria com conferência assistida.
- **Pendências:** CNPJ, site e política de privacidade da consultoria; verificar na documentação da Meta a assinatura de webhook no endereço alternativo; brilho do vidro líquido ainda diferente do protótipo (dono pediu para deixar para depois).

### 15/12 — PR #36: opção 3 da Deyzi, planejamento previdenciário (E8)

- **O que mudou:** pedido do dono. A lista de assuntos da Deyzi ganha "3 - planejamento previdenciário (saber quando e como se aposentar)". Escolha pelo número ou por palavra (planejamento, planejar, aposentar, aposentadoria). Sem perguntas: `packages/regras` ganha `desfechoPlanejamento()` (sempre `marcar_reuniao`, motivo `planejamento_previdenciario`, retorno em 0 dias; `VERSAO_REGRAS` 0.5.0). No CRM: atendimento no funil Comercial em **Qualificado**, benefício "Planejamento previdenciário", nota "Triagem da Deyzi: Planejamento previdenciário" e tarefa "Entrar em contato: planejamento previdenciário" para hoje às 9h no fuso da conta. Migration `20261215120000_bot_retorno_no_dia.sql` refaz `bot_atendimento_concluir`: retorno nulo = sem tarefa, 0 = tarefa no mesmo dia (antes só > 0). Seed da conta mestre com o serviço e o roteiro novos (o `setup.ps1` roda o seed). Demo da triagem com a opção 3. Testes em `packages/regras`, `packages/juridico` e `apps/web/tests/bot-whatsapp.test.ts`.
- **Decisões:** textos aprovados pelo dono em 15/12: "Entendi, é sobre planejamento previdenciário." e "Esse atendimento é feito por um especialista da nossa equipe. Já passei seu contato e a gente te chama por aqui em breve, em horário comercial."; tarefa de contato no mesmo dia.
- **Pendências:** rodar `git pull` e `setup.ps1` no PC.

### 16/12 — PR #37: Instagram e Facebook na tela Conversas, com a Deyzi e resposta pelo CRM (E8, E10)

- **O que mudou:** pedido do dono. Mensagens do Instagram (Direct) e da Página do Facebook (Messenger) chegam na mesma caixa de Conversas do WhatsApp. Banco: `conversa.canal` (enum `canal_conversa`), `conversa.id_rede` (PSID/IGSID), `numero_whatsapp` opcional, constraint `conversa_identificador_por_canal`, `origem_contato` com `instagram` e `facebook`, `conversa_resumo` com `canal` e `ultima_do_cliente_em`, função `bot_atendimento_receber_rede` (contato sem telefone). Webhook público `/api/webhooks/meta` (verificação `hub.verify_token` e assinatura `X-Hub-Signature-256` com o segredo do app); `lib/bot/meta.ts` lê o webhook (eco, outras contas e reações ignorados; anúncio por `referral`; anexo de áudio transcrito) e envia pela Página. O bot responde pela rede da conversa (`Destino`, `enviarPara`); bot e fila compartilhados entre os dois webhooks (`lib/bot/processo.ts`). Origem do lead "Instagram (orgânico)", "Facebook (orgânico)" ou "Meta Ads (tráfego pago)". `POST /atendimento/conversas/:id/mensagens`: a equipe responde pelo CRM nas três redes (assume se ninguém assumiu; 409 com o bot atendendo ou com outra pessoa; Instagram/Facebook até 24 h normal, até 7 dias com HUMAN_AGENT, depois 422). Tela Conversas: seletor Todos · WhatsApp · Instagram · Facebook, selo da rede em texto (sem cor nem logotipo, pedido do dono) e caixa de resposta. Configuração `META_*` no `.env`/compose e README passo 13. Testes em `apps/web/tests/bot-redes.test.ts`.
- **Decisões:** Instagram e Facebook por app da Meta no portfólio do próprio cliente (sem Tech Provider e sem revisão: app de uma empresa só); a Deyzi faz a triagem nas três redes; a equipe responde pelo CRM (dono, 16/12).
- **Pendências:** criar o app da Meta no portfólio da ColaresJur e preencher `META_*`; Instagram precisa ser profissional e ligado à Página; teste de envio real pela equipe (só os bloqueios têm teste automático); envio pelo CRM no WhatsApp passa a usar a Evolution.

### 16/12 — PR #38: seletor de rede de Conversas cabendo na trilha (E10)

- **O que mudou:** correção. Com quatro abas (Todos · WhatsApp · Instagram · Facebook) o texto não cabia nos 290 px da lista e "Facebook" vazava da trilha; o padding de `cheia` era sobrescrito pelo de `compacta`. Em `abas-vidro.tsx` o padding de `cheia` agora vem depois (`px-1`, `min-w-0`, sem quebra de linha).
- **Decisões:** nenhuma.
- **Pendências:** nenhuma.

### 16/12 — PR #39: perguntas do planejamento previdenciário na Deyzi (E8)

- **O que mudou:** pedido do dono. A opção 3 deixa de fechar na hora: a Deyzi faz 3 perguntas informais, uma de cada vez — idade (P1), tempo de contribuição estimado pela pessoa (P2, aceita "não sei") e se já foi servidor público (P3, sim/não/não sei). Sem preço, sem estimativa de aposentadoria e sem pedir extrato. `packages/regras/planejamento.ts`: `desfechoPlanejamento(respostas)` pede os campos na ordem e, completo, devolve sempre `marcar_reuniao` com retorno no mesmo dia (ninguém é descartado); idade fora de 16–100 ou tempo maior que a idade menos 14 é erro (o diálogo pergunta de novo antes); `VERSAO_REGRAS` 0.6.0. `packages/juridico`: perguntas P1–P3 no diálogo (estado `plan`; estados antigos sem o campo continuam valendo), textos novos, campos e rótulos na nota ("Idade", "Tempo de contribuição (estimativa do cliente)", "Já foi servidor público"). `docs/roteiros.md`: fluxo 3 reescrito com o guia da equipe (relatório preliminar R$ 300, completo R$ 2.000). Testes em `packages/regras`, `packages/juridico` e `apps/web/tests/bot-whatsapp.test.ts`.
- **Decisões:** a equipe vende o relatório, não a Deyzi; a Deyzi não dá estimativa de quando a pessoa se aposenta; perguntas: idade, tempo estimado e servidor público, sem ocupação atual (dono, 16/12).
- **Pendências:** Deyzi oferecer horário na agenda do Dr. Antonio (próximo PR, Google Agenda); revisar a faixa etária da campanha (48–62 hoje × 40–50 sugerido) junto com a localização Manaus + 40 km.

### 16/12 — PR #40: Deyzi oferece horários e marca a reunião no Google Agenda (E12, E8)

- **O que mudou:** pedido do dono. No desfecho "marcar reunião" (salário-maternidade, BPC e planejamento), com a agenda conectada, a Deyzi troca o "vou passar seu contato" por uma frase chamativa ("Você pode ter direito ao salário-maternidade!") e oferece 3 horários livres numerados + "nenhum desses horários serve". Escolheu: a Deyzi pede o e-mail para o convite ("não tenho" ou 2 tentativas: marca sem convidado; e-mail salvo no contato se ele não tinha), o CRM confere de novo no Google (freeBusy), cria o evento com Google Meet e a pessoa como convidada (o Google manda o convite), manda a data e o link, grava a atividade "reunião" no atendimento, move para "Reunião agendada" e conclui as tarefas abertas do bot. Ocupado no meio do caminho: oferece os livres de novo. "Nenhum", 3 respostas não entendidas ou falha do Google: tarefa "Combinar horário de reunião" para a equipe. Sem agenda ou sem horário livre: como antes. `packages/juridico`: `agenda/horarios.ts` (horários livres por dia e faixa no fuso da conta, espalhados por dia; função pura, testada) e etapa `agenda` no bot (`oferecerAgenda`, escolha por número ou dia da semana, `confirmarReuniao`, `reoferecerAgenda`). `apps/web`: `lib/agenda/google.ts` (OAuth, freeBusy, evento com Meet e revogação direto na API REST, sem biblioteca), `lib/agenda/deyzi.ts`, bot (`agendar`/`gravarAgenda`), rotas `/api/v1/agenda` (listar, PATCH agenda da Deyzi e horários, DELETE com revogação) e `/api/v1/agenda/google/conectar|retorno` (state em cookie httpOnly), seção **Configurações > Agenda**. Banco: `integracao_google_agenda` com `email`, `usada_pelo_bot` (uma por conta), `horarios_bot`; token cifrado (pgcrypto, `DADOS_SENSIVEIS_CHAVE`) e auditoria sem o token; funções `agenda_google_conectar/desconectar/token`, `agenda_do_bot`, `agenda_definir_do_bot/horarios`, `bot_atendimento_marcar_reuniao`, `bot_atendimento_tarefa_equipe`. `GOOGLE_CLIENT_ID/SECRET` no `.env`/compose; README passo 14; `docs/core/endpoints-api.md` (rotas em `/agenda`, não em `/integracoes/google`). Testes: `packages/juridico/tests/horarios.spec.ts`, `agenda-bot.spec.ts`, `packages/db/tests/agenda.spec.ts`, `apps/web/tests/agenda.test.ts`.
- **Decisões:** agenda E12 antecipada para a F1; reunião online pelo Google Meet, primeira conversa gratuita; horários padrão seg.–sex. 9–12 e 14–17, 30 min, 2 h de antecedência, 3 opções em 5 dias de atendimento; o convidado vê título e descrição, então só o nome da pessoa e o do escritório e um texto genérico (nada do caso; o id da conversa vai em propriedade privada do evento); app OAuth no Google Cloud do escritório, publicado (Gmail comum: aviso de app não verificado) (dono, 16/12).
- **Pendências:** dono: criar o app OAuth e preencher `GOOGLE_*` (passo 14) e o Dr. Antonio conectar a agenda; aba Agenda (#41); remarcar/cancelar pelo WhatsApp; lembrete no dia; feriados nos horários.

### 16/12 — PR #41: aba Agenda (E12)

- **O que mudou:** pedido do dono. Item **Agenda** ativo no menu (saiu de "F2"). Tela `/agenda`: semana de segunda a domingo (fim de semana só com compromisso), navegação ‹ Hoje ›, reuniões do CRM (marcadas pela Deyzi ou pela equipe; cliente, benefício, quem marcou, "Abrir" o atendimento e "Entrar no Meet") e, para quem conectou a própria agenda, os outros compromissos do Google (tracejados; a reunião que já está no CRM com o mesmo link do Meet não repete). **Nova reunião**: cliente, atendimento, título, data e hora no fuso da conta, duração e "criar no meu Google Agenda, com link do Meet". API: `GET /agenda/eventos?de&ate` (até 62 dias) e `POST /agenda/reunioes`; `lib/agenda/google.ts` lista eventos (`events.list`, recorrentes expandidos); função `agenda_google_meu_token` (só o próprio token, e só com a chave do servidor). Testes em `apps/web/tests/agenda.test.ts`.
- **Decisões:** a equipe vê as reuniões do CRM de todos; os compromissos pessoais do Google aparecem só para o dono da agenda (dono, 16/12).
- **Pendências:** remarcar/cancelar pelo WhatsApp e pela tela; lembrete no dia; feriados nos horários da Deyzi.

### 18/12 — PR #42: correções em Conversas (E8)

- **O que mudou:** pedidos do dono. (1) Balões: lead à esquerda, Deyzi e equipe à direita. (2) "Reunião marcada" só com reunião de verdade: a lista dizia "· reunião marcada" para todo lead qualificado (desfecho "reuniao"); agora `conversa_resumo` traz `reuniao_em` (atividade "reunião" do atendimento) e a lista mostra "Reunião marcada · qui 9:00" só com ela, senão "Qualificado"; a nota da triagem diz "Resultado: Qualificado". (3) Seletor Todas · Bot · Humano · Encerradas: abas com largura pelo texto (`flex-auto`), "Encerradas" não vaza. (4) Seletor de rede novo, diferente do de quem atende: "Todas" + botões redondos com os ícones oficiais (arquivos de marca enviados pelo dono, `public/redes/`), anel azul no ativo, nome ao passar o mouse e, embaixo, quantas conversas da rede esperam resposta (`GET /atendimento/conversas/contagem`); ícone da rede também em cada conversa da lista.
- **Decisões:** seletor de rede em ícones (dono, 18/12).
- **Pendências:** PRs #43 (textos padrão e modo Autônomo/Manual), #44 (follow-up), #45 (agenda em calendário).

### 18/12 — PR #43: textos padrão e modo Autônomo/Manual (E8)

- **O que mudou:** pedido do dono. **Configurações › Textos padrão**: respostas prontas com título e texto, pessoais ou da equipe (só admin), com marcadores `{primeiro_nome}`, `{nome}`, `{meu_nome}`, `{escritorio}`; cada pessoa marca um texto seu como **saudação ao assumir**. Na conversa, botão de textos ao lado do Enviar: escolhe e o texto entra no campo já preenchido. **Modo** de cada pessoa no topo de Conversas: **Manual** (ao assumir, a saudação fica no campo para revisar e enviar) ou **Autônomo** (a saudação sai sozinha; se o envio falhar, avisa e deixa no campo). Banco: `texto_padrao` (RLS: vê os da equipe e os seus; uma saudação por pessoa; saudação só pessoal) e `preferencia_atendimento` (modo, cada um o seu), auditadas. API: `/atendimento/textos` (GET, POST, PATCH, DELETE), `/atendimento/modo` (GET, PUT); `assumir` devolve `saudacao`. Envio da equipe extraído para `enviarDaEquipe` (mesmas regras de janela da Meta). Testes em `apps/web/tests/textos.test.ts`.
- **Decisões:** modo Autônomo/Manual por pessoa; no Autônomo o CRM executa tarefas sozinho, começando pela saudação ao assumir (dono, 18/12).
- **Pendências:** PRs #44 (follow-up) e #45 (agenda em calendário).

### 18/12 — PR #44: follow-up — devolver ao bot e lembretes (E8)

- **O que mudou:** pedido do dono. Na conversa assumida, botão **Devolver ao bot** (quem assumiu ou admin): a conversa volta para a Deyzi e começa o follow-up. Sem resposta, a Deyzi manda os lembretes do funil (padrão: 3, a cada 24 h, com `{primeiro_nome}`); sem resposta 24 h depois do último, encerra a conversa e o atendimento vai para Perdido ("Sem resposta aos lembretes"). A pessoa respondeu: a Deyzi **retoma** — triagem pela metade segue de onde parou; qualificada sem reunião e com agenda conectada, oferece horários de novo; senão, passa para a fila da equipe. Alguém assumiu no meio: lembretes cancelados. Instagram/Facebook fora das 24 h da Meta: volta para a equipe com tarefa. Agendador interno a cada minuto (`instrumentation.ts` → `lib/bot/agendador.ts` → `Bot.followUps()`). **Configurações › Lembretes (follow-up)**: por funil, ligar/desligar, intervalos e textos (até 6), só admin. Na conversa, quadro "Com a Deyzi: lembretes — 1 de 3 enviados · próximo …". Banco: `follow_up_funil` e `follow_up` (um ativo por conversa; lembretes copiados na hora de devolver), funções `bot_follow_up_enviado` e `bot_follow_up_fim` (esgotado, sem janela, respondido, cancelado). API: `POST /atendimento/conversas/:id/devolver`, `GET /atendimento/follow-up`, `PUT /atendimento/follow-up/:pipelineId`. Testes em `apps/web/tests/follow-up.test.ts`.
- **Decisões:** respondeu ao lembrete, a Deyzi retoma; 3 lembretes e encerra (Perdido); intervalos por funil (dono, 18/12).
- **Pendências:** PR #45 (agenda em calendário).

### 18/12 — PR #45: Agenda em calendário (E12)

- **O que mudou:** pedido do dono. A aba Agenda abre no **mês** (calendário de segunda a domingo, 5 ou 6 semanas, dias de outros meses apagados, hoje em destaque), com ‹ Hoje ›, nome do mês e troca **Mês | Semana** (a semana continua como era). Cada dia mostra até 3 compromissos (hora + cliente; tracejado = Google) e "+ N mais". **Clique no espaço vazio do dia**: abre o card do dia com todos os compromissos e "Nova reunião neste dia" (formulário já com a data, às 9h). **Mouse ou foco num compromisso**: card com cliente, horário, benefício, quem marcou, "Abrir" e "Entrar no Meet". Navegação na URL (`?vista=semana&data=AAAA-MM-DD`).
- **Decisões:** visão de mês como padrão da Agenda (dono, 18/12).
- **Pendências:** compromisso de teste na produção depois da atualização, para o dono ver (apagar depois); remarcar/cancelar pelo WhatsApp; lembrete no dia; feriados.

### 18/12 — PR #46: build do servidor quebrado pelo agendador (correção)

- **O que mudou:** depois do #44, o `setup.ps1` falhou no `next build` da imagem: o `instrumentation.ts` importava o agendador com um `return` antecipado, e o build do runtime edge tentou empacotar `node:crypto` (via `lib/bot/meta.ts`). Agora segue o padrão da documentação do Next: `if (process.env.NEXT_RUNTIME === 'nodejs') await import('./instrumentation-node')`, e o `instrumentation-node.ts` liga o agendador. O CI passa a rodar `pnpm --filter web build` (o mesmo da imagem) no job de lint e tipos, para esse tipo de erro aparecer no PR e não no servidor.
- **Decisões:** build do Next no CI (18/12).
- **Pendências:** nenhuma.

### 18/12 — PR #48: visual novo grafite + violeta, Kit de Marca, menu lateral e Início (E10)

- **O que mudou:** pedido do dono, a partir da proposta no canvas "CRM ColaresJur — nova proposta visual" (referências trazidas por ele). **Visual:** fundo cinza-claro `#eeeef2`, cartões brancos lisos de cantos 24 px com borda fina, grafite `#121216` para texto e item ativo, cor da marca só no que importa (botão principal com degradê, contadores, destaques); fonte Outfit nos títulos e números grandes (Inter no resto). O vidro e o soft UI saem de todas as telas: os utilitários `glass`, `vidro`, `vidro-marca` e `vidro-forte` viram superfícies lisas, e as abas passam a ter a pílula grafite. **Kit de Marca:** Configurações › Kit de Marca com a logo (saiu de Conta), a cor principal (6 prontas ou qualquer outra), os tons calculados, um selo de leitura (contraste) e a prévia; a cor vale para toda a equipe em todas as telas (`TemaDaConta`). Banco: `conta.cor_marca` (`#rrggbb`, regra `conta_cor_marca_formato`), auditada pelo trigger da conta; `PATCH /conta` aceita `corMarca` (só o dono). Tons e contraste em `apps/web/lib/tema.ts` (texto branco ou grafite no botão e texto escurecido até 4,5:1). **Menu lateral:** cartão branco com logo e nome do escritório, seções Atendimento (Início, Conversas, Jornada) e Escritório (Clientes, Tarefas, Agenda), contadores, cartão da Deyzi (conversas esperando a equipe), Configurações e usuário. **Início:** pílula das conversas esperando, data e **Cadastrar lead**; cards Leads da semana (curva por dia e etapas da triagem), Triagem da Deyzi (anel com % que terminam, 30 dias, e tempo médio), Agenda de hoje (próxima em destaque), Contratos fechados (6 meses, mês atual em destaque) e Tarefas de hoje. Números de `GET /inicio/resumo`, sob RLS e no fuso da conta; sem dado, o card aparece zerado. **Outras telas:** títulos soltos sobre o fundo, balões da Deyzi (tom claro da marca) e da equipe (grafite) na conversa, seletor de rede em grafite, colunas da Jornada em cinza com cartões brancos. Testes: `tests/tema.test.ts`, `tests/inicio.test.ts` e cor da marca em `tests/conta.test.ts`.
- **Decisões:** visual grafite + violeta no lugar do vidro; menu lateral (não no topo); Kit de Marca em Configurações com cor por conta; card sem dado aparece zerado; "Cadastrar lead" no Início; PR #47 (sombra do card da Agenda) fechado sem merge, porque o visual novo refaz o card (dono, 18/12).
- **Pendências:** contratos contam negócios ganhos pela data da última atualização (não há data própria de "ganho"); modo escuro não recebe a cor da marca; telas de Agenda, Jornada e ficha do cliente ainda sem o redesenho completo da proposta (só o visual base).

### 18/12 — PR #49: fechamento do planejamento mais curto, chamando para marcar (E8)

- **O que mudou:** pedido do dono depois de uma conversa real em que os dois balões do fim do planejamento (cerca de 45 palavras) pareceram afastar a pessoa. Sem a agenda conectada, o fim agora é **um balão só**, com o primeiro nome quando a Deyzi sabe: "Obrigada, Maria! O próximo passo é uma conversa gratuita com o nosso advogado, por vídeo. Qual o melhor dia e horário pra você?". Quando a pessoa responde o dia e o horário, a Deyzi diz "Anotado! A equipe confirma o horário com você aqui. 😊" e a conversa passa para a equipe (antes: "Recebi sua mensagem! Uma pessoa da equipe vai te responder…"); se a reunião já foi marcada pela agenda, segue o texto de antes. Com a agenda conectada nada muda: o balão sai e entram os horários livres. Na pergunta de servidor público, "sou CLT", "carteira assinada", "celetista" e "trabalhei em empresa" passam a valer como **não** (antes a Deyzi pedia "sim ou não" duas vezes). **Correção do #48:** a fonte Outfit passa a ficar no repositório (`apps/web/app/fontes`, licença OFL) em vez de baixada do Google na hora do build, que falhou no CI e poderia falhar no PC.
- **Decisões:** fechamento do planejamento em um balão que já pergunta o dia e o horário (dono, 18/12).
- **Pendências:** resposta de formulário do anúncio (WhatsApp Flows, "Participar agora") ainda chega como "arquivo"; conectar a agenda do Google do advogado (README, passo 14).

### 18/12 — PR #50: telas fiéis ao canvas e menu no topo (E10)

- **O que mudou:** o dono viu no PC que o #48 tinha refeito de verdade só o Início e o menu lateral; Conversas, Agenda, Jornada e ficha tinham só cores novas, longe das pranchas. Agora cada tela segue a prancha do canvas: **menu no topo** (logo, páginas numa pílula com a ativa em grafite, contadores, busca, avisos, configurações e menu da conta; o menu lateral saiu); **Conversas** com busca por nome ou número, avatares com o ícone da rede, etiquetas de situação (reunião, espera a equipe, com a Deyzi), abas Todas/Bot/Equipe/Encerradas sublinhadas, cabeçalho com "Abrir atendimento", campo arredondado e o painel da triagem fixo só em telas muito largas (botão "Triagem" nas outras); **Agenda** com título do mês, Mês/Semana em pílula, dias com fundo (fim de semana mais escuro, hoje com contorno da marca), compromissos por cor (Deyzi, equipe, Google) com legenda, e ao lado o dia escolhido (a próxima reunião em grafite com Meet) e os próximos horários livres que a Deyzi ofereceria pela agenda dela; **Jornada** com colunas abertas e cartões brancos; **ficha do cliente** em 3 colunas (perfil, jornada/triagem/atendimentos/histórico, próxima reunião e tarefas); **Início** com as tarefas em cartões com círculo (a atrasada em grafite); **Kit de Marca** em cartões (Logo, Cor principal, Prévia). Campos de formulário e listas de seleção no estilo novo. Conferência antes do PR: prévia local com dados de exemplo e comparação lado a lado com as pranchas.
- **Decisões:** só menu no topo (dono, 18/12); toda mudança visual passa por comparação lado a lado com o canvas antes do merge (dono, 18/12).
- **Pendências:** Contratos sem a troca Semana/Mês/Ano e sem a linha de meta da prancha (falta o dado de meta); documentos na ficha (F2).

### 18/12 — PR #51: pílula do menu com mola (E10)

- **O que mudou:** pedido do dono. No menu do topo, a pílula grafite da página ativa agora **desliza** até a página escolhida com uma mola amortecida (passa ~3% do alvo e assenta em ~600 ms, curva `--mola-ios` em `globals.css`) e **estica como uma gota** no caminho (`@keyframes gota`), no estilo das abas do iOS. Ela sai no clique, sem esperar a página carregar; o item apertado encolhe um pouco (toque). Com "reduzir movimento" ligado no sistema, não há animação. Conferido gravando a animação na prévia local.
- **Decisões:** animação de mola no seletor de páginas (dono, 18/12).
- **Pendências:** nenhuma.

### 18/12 — PR #52: docs do frontend, manual de identidade visual e pacote de migração (E7, E10)

- **O que mudou:** pedido do dono.
  - [`docs/frontend.md`](frontend.md) explica:
    - stack, onde fica cada coisa e as peças compartilhadas;
    - regras do frontend e o Kit de Marca;
    - como fazer ou mudar uma tela (sempre a partir da prancha do canvas);
    - a **prévia local** (`apps/web/scripts/previa`: servidor falso com dados de exemplo e `foto.py`), usada para comparar telas com o canvas antes do merge;
    - de onde cada tela tira os dados.
  - [`docs/identidade-visual.md`](identidade-visual.md) é o manual do visual "grafite + violeta": princípios, cores (neutras, da marca e de situação, com contraste), tipografia, forma e espaço, componentes, movimento, voz dos textos, faça/não faça e um checklist de revisão.
  - **Pacote de migração:** `infra/local/exportar.ps1` roda no PC antigo. Ele:
    - para o site, o bot e o túnel;
    - copia o banco (CRM, n8n, Evolution), a sessão do WhatsApp, os dados do n8n e o `.env`;
    - escreve um manifesto com SHA-256;
    - deixa o PC antigo parado e com as tarefas automáticas desligadas;
    - com `-ManterLigado`, faz só um ensaio e religa tudo.
  - `infra/local/importar.ps1` roda no PC novo. Ele confere o pacote, restaura o `.env`, o banco e os volumes e roda o `setup.ps1`.
  - Manual passo a passo em [`infra/local/MIGRAR.md`](../infra/local/MIGRAR.md): pendrive com BitLocker To Go, ensaio, exportar, importar, conferir, fechar o PC antigo, voltar atrás e perguntas comuns.
  - As abas em pílula usam a mesma mola do menu (`--mola-ios`).
- **Decisões:** migração por pacote com os dois PCs nunca ligados ao mesmo tempo (o túnel e o WhatsApp não podem atender em dois lugares); a sessão do WhatsApp vai no pacote para não ler o QR code de novo (18/12).
- **Pendências:** testar o pacote numa migração real (os scripts PowerShell não rodam no CI).
### 21/12 — PR #53: recepção da Deyzi em 1 balão, perguntas abertas (E8)

- **O que mudou:** pedido do dono. A recepção mandava até 6 balões antes de a pessoa poder responder, e isso afastava clientes. Agora:
  - **Chegada em 1 balão só:** cumprimento com o nome ("Oi, Maria! Sou a Deyzi, da … 😊"). Em seguida, ou a pergunta do assunto ("Posso te ajudar com salário-maternidade, BPC para criança autista ou aposentadoria. Qual desses é o seu caso?"), ou, se a 1ª mensagem já diz o assunto, "Vou te ajudar com…" com a 1ª pergunta. Na última linha, o aviso LGPD curto.
  - **Aviso LGPD curto:** "🔒 Seus dados ficam em sigilo (LGPD)." Versão do aviso gravada no consentimento: `2026-12-21.1`.
  - **Pedido de nome:** também em 1 balão. Depois do nome, "Prazer, Maria!" vem no mesmo balão do assunto.
  - **Depois da escolha:** "Certo, BPC!" e a 1ª pergunta no mesmo balão.
  - **Perguntas de escolha sem lista numerada:** situação (grávida/nasceu), atividade sem carteira e saída do emprego são perguntas abertas. A lista numerada só aparece quando a Deyzi não entende (as duas primeiras falhas mostram a lista).
  - **Mais jeitos de responder:** "tive", "ganhei", "3 meses", "barriga", "me aposentar" etc.
  - **Horários da agenda:** valem por dia e hora ("terça às 14", "quarta 9h", "dia 17 às 9", "16/12 9:00"). Só escolhe quando sobra um horário.
- **Decisões:** recepção em 1 balão, perguntas abertas com a lista numerada só quando a Deyzi não entende, emojis 😊 e 🔒 mantidos, aviso LGPD curto (dono, 21/12).
- **Pendências:** enxugar também os finais com 3 a 5 balões (sem direito no salário-maternidade, sem laudo no BPC), se o dono aprovar.

### 21/12 — PR #54: etapa do funil no topo da conversa (E10)

- **O que mudou:** pedido do dono, para qualificar ou desqualificar o lead sem sair da conversa.
  - **Seletor de etapa** no topo da conversa, ao lado do nome. Mostra a etapa atual. Ao clicar, abre a lista das etapas do funil com a atual marcada; escolher outra move o atendimento na hora (rota `mover`, com auditoria e histórico).
  - **Contrato assinado** fica separado no fim da lista e marca o atendimento como ganho (rota `ganhar`).
  - **Desqualificar** fica em vermelho no fim da lista. Abre uma caixa com os motivos de perda que a ficha do atendimento já usa (Desqualificado pela triagem, Não respondeu, Escolheu outro escritório, Desistiu, Outro) e uma observação opcional; grava em "motivo da perda" (rota `perder`). A conversa continua aberta.
  - **Conversa sem atendimento:** o seletor usa o atendimento da triagem ou, sem ele, o mais recente do cliente. Sem nenhum, escolher uma etapa cria o atendimento no funil padrão, já nessa etapa.
  - Sem mudança no banco nem na API. Funções puras em `apps/web/lib/funil.ts` (agrupar etapas, força da cor, texto do motivo), com teste.
  - Canvas: quadro novo "Conversas · etapa do funil" e o seletor no quadro Conversas, com as etapas e os motivos reais. Comparação lado a lado canvas × código feita antes do merge.
  - Prévia local: etapas reais do funil nos dados de exemplo, `GET /negocios/:id` e `CLICAR=` no `foto.py` para fotografar menus abertos.
- **Decisões:** desqualificar usa a mesma lista de motivos da ficha do atendimento, para os relatórios não terem duas listas (21/12).
- **Pendências (comparação canvas × código de 21/12):**
  - Início: alternância Semana/Mês/Ano e linha da meta em Contratos; selo "No ar" na Triagem da Deyzi; próxima reunião em destaque com botão Meet e horário livre na Agenda de hoje; botão "Conversa" e selo "Deyzi" nas tarefas.
  - ~~Jornada~~: feita no #55.
  - Agenda: reunião atual em destaque com "Entrar no Meet" e "Conversa"; visão Dia; horários livres em formato curto ("Hoje 16:00").
  - Ficha do cliente: cartão Documentos (pedir documento), CPF "guardado cifrado" e cidade; tarefas com marcador redondo.
  - Kit de Marca: campo "Nome que aparece no menu"; rosca de 86% na prévia de gráficos.

### 22/12 — PR #55: Jornada fiel ao canvas (E10)

- **O que mudou:** a Jornada (kanban dos atendimentos) refeita pela prancha "Jornada" do canvas.
  - **Cabeçalho:** "Jornada" com "N leads nesta semana, do primeiro "oi" ao contrato" (atendimentos abertos nos últimos 7 dias); filtro por assunto em pílulas (Todas e os benefícios ativos); botão "Novo lead". Funil, Kanban/Lista, busca e responsável numa linha abaixo.
  - **Colunas:** largura dividida pela tela, bolinha com a mesma régua de cor do seletor de etapa (#54) e contador no título; colunas de perda recolhidas em cartões pequenos.
  - **Cartão novo:** ícone da rede, nome, há quanto tempo o cliente escreveu ("12 min", "09:12", "ontem", "qua"), assunto e uma linha de situação: "Com a Deyzi · respondeu há 1 h", "Espera a equipe · 20 min", "Reunião seg 14h", "Assinado · R$ 2.000", "Ainda sem resposta", "Conversa encerrada" ou "Sem conversa ainda". Reunião hoje deixa o cartão escuro, em destaque. O menu "Mover para" aparece ao passar o mouse.
  - Os dados vêm da lista de conversas (rede, situação, última mensagem do cliente, reunião), cruzada com os atendimentos pelo cliente. Sem migration e sem mudança na API. Funções puras em `apps/web/lib/jornada.ts`, com teste.
  - Prévia local: reunião hoje, lead sem resposta e um contrato assinado nos dados de exemplo.
- **Decisões:** no lugar de "Pergunta 3 de 5" do canvas, "Com a Deyzi · respondeu há X", porque a Deyzi não grava a posição na triagem de um jeito contável (22/12).
- **Pendências:** "Pergunta X de Y" exige gravar o progresso no motor da Deyzi; a Jornada lê as 200 conversas mais recentes (lead com conversa mais antiga aparece como "Sem conversa ainda").

### 23/12 — PR #56: modelo de entrega na documentação (só docs)

- **O que mudou:** só documentação, a pedido do dono.
  - `CLAUDE.md`: o CRM deixa de ser descrito como "vendido como SaaS"; passa a ser entregue sob medida pela consultoria, com pagamento único e na infraestrutura do cliente. Hospedagem: infraestrutura do cliente (nuvem só se ele quiser e pagar). Regra 12 nova: nenhum custo mensal obrigatório.
  - `docs/core/tese-de-produto.md`: seção "Revisão 23/12" em "Modelo de entrega" (substitui "hospedagem inclusa" e "instância em nuvem" de 13/12).
  - `docs/planejamento/`: F5 sem "SaaS"; "Revisão 23/12" com os pedidos do Dr. Antonio (E20 Honorários por serviço, DJEN antecipado, entrada pelo relatório, caso "Tipo — Nome", financeiro) e o E21 Assistente em duas camadas, todos propostos e sem ordem aprovada.
  - `docs/alinhamento.md` e `infra/local/README.md`: notas de estado; contas sempre em nome do escritório; o risco "só para piloto fechado" vira "um servidor só", com as medidas para reduzir o risco.
  - Novo `docs/entrega/caderno-de-entrega.md`: modelo do caderno que o cliente recebe (máquina, contas, onde ficam as chaves, backup, garantia, riscos assinados).
- **Decisões (23/12):**
  - Entrega sob medida, pagamento único (pode parcelar), sem mensalidade da consultoria.
  - Infraestrutura do cliente por padrão; contas criadas já no nome do cliente; nenhum custo mensal obrigatório (regra 12).
  - Garantia depois da entrega (90 dias, a confirmar no contrato) e depois só horas sob demanda.
  - Assistente com IA em duas camadas: comandos fixos sem IA e IA só como reserva, com fornecedor trocável e chaves do cliente.
- **Pendências:** confirmar com o Dr. Antonio a regra de honorários (base contratual, salário-maternidade), a ordem dos épicos E20, DJEN e E21 e a lista de comandos da camada 1 do assistente.
### 27/12 — PR #57: publicações do DJEN e andamento pelo DataJud (E13, PR 1 e 2 juntos)

- **O que mudou:**
  - **Banco:** tabelas `advogado_monitorado`, `processo` e `publicacao` (módulo Processos, `packages/db/schema/modulos/processos.ts`), com `conta_id`, RLS, auditoria e testes (`packages/db/tests/processos.spec.ts`). Publicação só é inserida pela função `djen_registrar` (service_role, autor "Bot"); o usuário só marca como lida e liga a um processo; o texto do diário não pode ser alterado. A mesma publicação vinda de fontes diferentes vira uma só (chave = processo + data + texto normalizado; `fontes` lista de onde veio). Processo cadastrado puxa as publicações do mesmo número.
  - **Busca:** `lib/processos/djen.ts` lê a API pública do DJEN (campos conferidos com a resposta real do PC do escritório em 27/12, 63 publicações em dezembro), com paginação e texto sem HTML. O agendador do app (`lib/bot/agendador.ts`) busca a cada 6 h, ou em até 1 minuto depois de "Buscar agora". Primeira busca traz 30 dias sem criar tarefa; as seguintes criam uma tarefa "Ler N publicações novas". Erro fica registrado no advogado e a busca tenta de novo depois.
  - **API:** `/publicacoes` (lista, contagem, lida, várias lidas, vincular) e `/processos/advogados` (só admin altera).
  - **Telas:** "Publicações" no menu, com contador; caixa à esquerda e publicação aberta à direita, com vínculo ao caso (escolhe o cliente e o atendimento, ou cria o caso). Seção Configurações › Publicações para cadastrar a OAB. Prancha nova "Publicações (DJEN)" no canvas e comparação lado a lado feita.
  - **Docs:** regra 13 no `CLAUDE.md` (setup fácil: configuração na tela; segredo pelo setup ou guia, no caderno de entrega); caderno de entrega com a linha do DJEN; rotas no README da API; plano com a ordem aprovada (DJEN, assistente, honorários) e a Assinatura no modelo do LinkLei depois.
- **Decisões (27/12):**
  - Ordem: DJEN e diários, depois assistente, depois honorários (só campos).
  - Diário do Amazonas só se o teste de 3 a 4 semanas mostrar buraco no DJEN.
  - A busca do DJEN roda no agendador do app, não no n8n (menos peças para configurar).
  - Regra 13: setup fácil.
  - **Andamento (o que seria o PR 2, junto a pedido do dono):**
    - Banco: tabela `movimentacao` (só leitura para o usuário; gravação pelo agendador com `datajud_registrar`, sem repetir pela chave) e campos novos no processo (assunto, ajuizamento, consulta, erro). Testes no `processos.spec.ts`.
    - `lib/processos/datajud.ts`: tribunal pelo número CNJ (TJs, TRFs, TRTs, TREs, STJ), consulta à API pública do DataJud com a chave pública do CNJ, movimentos de todos os graus juntos e sem repetição. `lib/processos/fases.ts`: fases (ação na Justiça, citação, perícia, sentença, trânsito em julgado, pagamento, arquivado) pelos nomes dos movimentos. Testes no `datajud.test.ts`.
    - Agendador: consulta uma vez por dia (20 h desde a última) ou com "Atualizar agora", até 20 processos por ciclo; sem `DATAJUD_CHAVE` não consulta e a tela avisa.
    - API `/processos` (lista, cadastro pelo número, detalhe com movimentações e publicações, atualizar agora, vínculo). Testes no `processos.test.ts`.
    - Telas: página do processo pela prancha "Ficha do cliente · processo" (fases, andamento com filtro Tudo / Publicações / Movimentações, "Última novidade" com "Atualizar agora", processos do cliente); cartão "Processos" na ficha do cliente com "+ Ligar processo"; "Abrir processo" na publicação.
    - Setup: `DATAJUD_CHAVE` no `.env.example`, no `docker-compose.yml`, aviso no `setup.ps1`, passo 15 no guia do servidor e linhas no caderno de entrega.
- **Pendências:** prazos com calendário forense (E14) para o cartão "Próximo prazo" da prancha; rascunho da mensagem para o cliente; teste paralelo com o Diário do Amazonas; no PC: cadastrar a OAB do Dr. Antonio e colar a chave do DataJud (guia, passo 15).

### 27/12 — PR #58: assistente, camada 1 sem IA (E21)

- **O que mudou:**
  - **Botão flutuante** no canto inferior direito de todas as telas, com notinha "Assistente · Ctrl K" no hover; abre um painel de conversa (prancha "Assistente" no canvas, comparação lado a lado feita).
  - **Comandos sem IA** (`lib/assistente/interpretar.ts`, puro, com testes): criar tarefa ("coloque uma tarefa para reabordar a Maria dia 03/01/2027", "bot, pegue o cliente Fulano e ..."), mover de etapa, desqualificar com motivo, anotar, abrir ficha, processo, agenda do dia, tarefas (hoje, atrasadas, próximas), leads (hoje, semana, mês, por benefício), conversas esperando, publicações novas e ajuda. Entende datas por extenso e numéricas e horas.
  - **Confirmação:** toda ação que muda dado mostra um cartão com Confirmar, Editar e Cancelar; cliente com nome parecido pergunta qual.
  - **Auditoria "via Assistente":** coluna `registro_auditoria.origem`; o app repassa o header `x-crm-origem: assistente` ao banco e a função `auditar()` grava (só esse valor é aceito).
  - **Tarefa de dia inteiro:** coluna `atividade.dia_inteiro`; vence às 23:59 no fuso da conta (trigger); a tela mostra "dia inteiro" e o formulário de nova tarefa ganhou a opção.
  - Testes: `packages/db/tests/assistente.spec.ts`, `apps/web/tests/assistente.test.ts` e `assistente-api.test.ts`. Prévia local com busca de clientes.
- **Decisões (27/12):** botão flutuante em vez de botão no menu; tarefa sem hora = dia inteiro; desqualificar pelo assistente liberado.
- **Pendências:** camada 2 (IA trocável pelo `.env`, sempre traduzindo para os mesmos comandos com confirmação).

### 27/12 — PR #59: assinatura digital grátis no modelo LinkLei (E9)

- **O que mudou:**
  - **Escritório:** cartão **Documentos** na ficha do cliente; janela **Enviar para assinatura** (contrato de honorários, procuração, declaração de hipossuficiência; liga ou desliga código no WhatsApp, código por e-mail, selfie e localização; gov.br aparece como opcional "em breve"); campos que a ficha não tem (CPF, endereço, honorários, cidade) são pedidos na hora; **Enviar pela Deyzi** ou **Copiar link**. Acompanhamento com linha do tempo, **Assinar como escritório** (contrato), Baixar PDF, Certificado, Link de verificação, Reenviar e Cancelar.
  - **Cliente no celular** (`/a/:token`, sem conta): ler e aceitar, código de 6 números (WhatsApp ou e-mail, 5 tentativas, reenvio a cada 45 s), selfie pela câmera (ou foto do aparelho), nome digitado ou desenhado, localização (pode negar), revisar e assinar; tela final com o código de verificação e o PDF.
  - **PDF:** documento gerado no servidor (`pdf-lib`) com rodapé e código; página **Certificado de evidências** no fim (hash do original, hash da cadeia de evidências, assinante com CPF mascarado, selfie, aparelho, local, assinatura, escritório, linha do tempo, QR do link de verificação). Cópia vai ao cliente pelo WhatsApp.
  - **Verificação pública** (`/verificar`): código `CJ-XXXX-XXXX` ou o PDF; diz "íntegro" ou "arquivo diferente do assinado" e confere a cadeia de eventos. Sem dados pessoais.
  - **Banco:** `modelo_documento` (texto editável, versão), `arquivo_assinatura` (PDFs, selfie e desenho cifrados com pgcrypto, só inserção, vão no backup), novos eventos e status `aguardando_escritorio`; hash de cada evento calculado no banco (trigger, relógio do servidor) e função que confere a cadeia; escritório só registra os eventos dele; evidência final só pelo servidor. Auditoria em envelope, documento e modelo.
  - **Configurações › Assinatura:** textos dos modelos com os campos e o cartão "No servidor" (chave, WhatsApp, e-mail, endereço). Guia do servidor passo 16, caderno de entrega e `.env.example` (`GEOCODIFICACAO_URL`, OpenStreetMap grátis para a cidade).
  - Testes: `packages/db/tests/assinatura.spec.ts`, `apps/web/tests/assinatura.test.ts` e `assinatura-api.test.ts` (fluxo inteiro, do envio à verificação). Prévia local com os passos (`/a/ler` … `/a/pronto-final`). Comparação lado a lado canvas × código das três pranchas.
- **Decisões (27/12):** tudo grátis, assinatura eletrônica avançada (Lei 14.063/2020, MP 2.200-2 art. 10 §2); arquivos no próprio Postgres, cifrados; logotipos do ITI e da ICP-Brasil não entram (selos só em texto; o de ICP só quando houver e-CNPJ); o certificado mostra o "hash das evidências" no lugar do "hash final" (um PDF não consegue conter o próprio hash; o hash final fica guardado e é o que a verificação compara); contrato de honorários exige a assinatura do escritório, procuração e declaração não.
- **Pendências:** próximo PR com gov.br (devolver o PDF assinado e conferir), lacre do PDF com certificado próprio, carimbo de tempo gratuito e selo ICP com e-CNPJ A1; textos reais dos modelos (Dr. Antonio); primeiro contrato real (M10).

### 30/12 — PR #60: login que desloga (kong) e modelo novo da IA da Deyzi (E11)

- **O que mudou:**
  - **Kong:** depois que o `setup.ps1` recriou o serviço de login, o kong continuou no endereço antigo e respondia 502; o CRM aceitava a senha e deslogava em seguida (visto em 30/12 com o login do dono). O `setup.ps1` e o `iniciar.ps1` agora reiniciam o kong no fim. Guia do servidor: "Entra e desloga logo em seguida".
  - **IA da Deyzi:** a Groq desligou o `llama-3.3-70b-versatile` em 16/08/2026 e a Deyzi estava sem IA (`Groq chat: HTTP 404`), só com as regras fixas. Padrão agora `openai/gpt-oss-120b`; para modelos que raciocinam, o pedido usa esforço baixo, não devolve o raciocínio e tem limite de 1024 tokens (com 60, a resposta vinha vazia). Limite ajustável sem PR pelo `GROQ_MAX_TOKENS` (vazio = automático). Leitura do JSON tolera texto em volta. `.env.example` e guia do servidor (item 12.1) explicam a troca pelo `GROQ_MODELO`. Teste: `apps/web/tests/groq.test.ts`.
- **Decisões (30/12):** reiniciar o kong sempre no fim do setup e do início automático (barato e evita o 502).
- **Pendências:** conferir no PC que a Deyzi volta a usar a IA com o modelo novo; pacote de migração para outra máquina; monitoramento e manutenção remota ("overwatch").

## 5. Índice de decisões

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
| 04/12 | Jurídico primeiro: produto = CRM Jurídico (vertical previdenciário da ColaresJur) até o lançamento; Core genérico extraído na F5; fases F0 a F5 e marcos M7 a M13 | Dono (prioridade do advogado-chefe: chatbot + CRM) | `docs/planejamento/2026-12-04-juridico-primeiro.md`, `CLAUDE.md` |
| 04/12 | Jurídico segue neste repositório; código só do jurídico em `packages/juridico` e `apps/web/app/(juridico)`; repositório do Core só na F5 | Dono | `CLAUDE.md` (Produto atual, Estrutura) |
| 04/12 | Prioridade atual = F0 (infra) e F1 (chatbot + CRM); E10 passa a ser parte da F1 | Dono | `CLAUDE.md`, `docs/log-desenvolvimento.md` (seção 2) |
| 04 a 07/12 | Oracle abandonada: upgrade PAYG travado com reserva de US$ 100 no cartão; chamado 16914615 pede cancelar o upgrade e estornar | Dono | `docs/log-desenvolvimento.md` (E7) |
| 06/12 | Domínio `colaresjur.com.br` no Registro.br (R$ 40/ano, CNPJ do escritório), DNS na Cloudflare Free | Dono | `infra/local/README.md` (passo 6) |
| 06/12 | Rótulos da UI do jurídico: Contato → Cliente, Negócio → Atendimento, Serviço → Benefício, Atividade → Tarefa; barra lateral no estilo do LinkLei | Dono (protótipos no canvas) | pendente no código (E10) |
| 06/12 | Tema cobalto `#0047ab` no protótipo; troca do tema sálvia no código pendente | Dono (protótipos no canvas) | `apps/web/app/globals.css` (#22) |
| 07 e 08/12 | Hostinger KVM 2 descartada (sem pagamento anual adiantado; mensal R$ 108,99) e mantida como plano B; planos gratuitos de AWS, GCP e Azure descartados (duram pouco ou têm 1 GB de RAM) | Dono | `docs/log-desenvolvimento.md` (E7) |
| 07/12 | Servidor do piloto = PC Windows 11 do dono (Docker Desktop/WSL2) + Cloudflare Tunnel em `crm.colaresjur.com.br`; Oracle cancelada (estorno pedido); Hostinger mensal como plano B; só piloto fechado | Dono | `infra/local/`, `CLAUDE.md`, `docs/alinhamento.md` |
| 08/12 | Portas do servidor local no `.env` (`PORTA_*`, padrões 13000/15421/15423/15432/15678/18080) e conferidas pelo setup antes de subir | PO (bug no PC do dono) | `infra/local/docker-compose.yml`, `infra/local/setup.ps1` |
| 08/12 | Comandos para o dono sempre em PowerShell (inclusive para criar/editar arquivos), passo a passo para leigo, um comando por bloco, dizendo onde clicar e o que deve aparecer | Dono | `CLAUDE.md` (Como trabalhar), `infra/local/README.md` |
| 08/12 | Troca do token do túnel (exposto no chat) adiada | Dono | `docs/log-desenvolvimento.md` (PR #21) |
| 08/12 | Login do app pelo servidor (`/api/v1/auth/login`), sessão em cookie httpOnly (`Secure` por HTTPS); navegador nunca recebe a chave anon; middleware protege as páginas | PO (plano do E10 aprovado pelo dono) | `apps/web/lib/api/recursos/sessao.ts`, `apps/web/middleware.ts` |
| 08/12 | Benefício de interesse no Novo cliente abre um atendimento por benefício; origem Indicação/Outro em `origemDetalhe`; registro rápido grava tarefas (sem rota própria) | PO (plano do E10) | `apps/web/app/(juridico)/(app)/clientes/` |
| 08/12 | Abas de Tarefas pelo dia do vencimento no fuso da conta (Hoje inclui as de hoje já passadas; Atrasadas = antes de hoje; sem data em Próximas); tarefa sem responsável no MVP (a tabela não tem a coluna) | PO (plano do E10) | `apps/web/app/(juridico)/(app)/tarefas/` |
| 08/12 | Caixa de conversas pelas rotas do módulo (`/atendimento/conversas`), lista pela view `conversa_resumo` com `security_invoker`; Assumir = 409 se outra pessoa já assumiu ou se encerrada; responder pelo CRM fica para o E8 | PO (plano do E10) | `apps/web/lib/api/recursos/conversas.ts`, `supabase/migrations/20261208120000_conversa_resumo.sql` |
| 08/12 | Configurações do MVP com as rotas existentes (membros só leitura); conta: só o dono altera nome e fuso, auditada por trigger próprio (`auditar_conta`) | PO (plano do E10) | `apps/web/app/(juridico)/(app)/configuracoes/`, `apps/web/lib/api/recursos/conta.ts`, `supabase/migrations/20261208130000_auditoria_conta.sql` |
| 08/12 | M7 fechado: dono entrou em `https://crm.colaresjur.com.br`; F0 concluída, pendências operacionais do E7 em paralelo à F1 | Dono | `docs/log-desenvolvimento.md` (seção 1, E7) |
| 09/12 | Resend como SMTP do Supabase Auth (`smtp.resend.com:465`, chave em `RESEND_API_KEY`); sem chave, recuperação por e-mail desligada e plano B `redefinir-senha.ps1` | Dono (plano de 08/12) | `infra/local/docker-compose.yml`, `infra/local/setup.ps1`, `infra/local/redefinir-senha.ps1` |
| 09/12 | Senha com mínimo de 6 caracteres e pelo menos 1 caractere especial, mesmo schema Zod na tela e no servidor; Auth com mínimo 6 | Dono | `apps/web/lib/senha.ts` |
| 09/12 | Domínio e remetente só pelo `.env` (`DOMINIO_CRM`, `EMAIL_REMETENTE`, `EMAIL_NOME`, `EMAIL_RESPONDER_PARA`), pensando na F5: domínio próprio do produto como padrão e domínio do cliente opcional via Cloudflare for SaaS | Dono | `infra/local/.env.example`, `infra/local/docker-compose.yml`, `apps/web/public/emails/recuperar-senha.html` |
| 09/12 | Recuperação e troca de senha pelo servidor (`/api/v1/auth/esqueci-senha`, `/redefinir-senha`, `/trocar-senha`): resposta neutra, limites por IP, e-mail e usuário, auditoria sem a senha | PO (plano aprovado pelo dono em 08/12) | `apps/web/lib/api/recursos/senha.ts`, `apps/web/lib/api/limite.ts` |
| 08/12 | Backup diário às 18:00; CRM sobe sozinho após o login (`iniciar.ps1`); alertas por e-mail pelo Resend; monitor de disponibilidade no GitHub Actions avisando só quando o estado muda | Dono | `infra/local/iniciar.ps1`, `infra/local/backup.ps1`, `.github/workflows/monitor.yml` |
| 09/12 | Bot do WhatsApp: Evolution manda `MESSAGES_UPSERT` direto para o app (`/api/interno/whatsapp`, segredo no `.env`, fora do túnel), sem n8n | Dono (plano de 09/12) | `apps/web/app/api/interno/whatsapp/route.ts`, `infra/local/docker-compose.yml` |
| 09/12 | Sem lista de teste: atende quem mandar mensagem, só com `BOT_ATIVO=true` (padrão `false`: registra e mostra em Conversas sem responder) | Dono | `apps/web/lib/bot/config.ts`, `infra/local/.env.example` |
| 09/12 | Bot só atende contato novo; cliente da conta, conversa assumida ou passada para a equipe: bot calado | Dono | `supabase/migrations/20261209180000_bot_whatsapp.sql` (`bot_atendimento_receber`), `apps/web/lib/bot/bot.ts` |
| 09/12 | Mesmo roteiro da demo: motor de diálogo único em `packages/juridico`, usado pela demo e pelo bot; desfecho pelo `packages/regras` | Dono | `packages/juridico/src/triagem/` |
| 09/12 | IA Groq só para extrair valor de texto livre e transcrever áudio (Whisper); sem chave, só palavras-chave e pedido para escrever | Dono | `apps/web/lib/bot/groq.ts`, `packages/juridico/src/triagem/ia.ts` |
| 09/12 | Todos os textos do bot num arquivo só (bot e demo; na demo só a simulação fica à parte) | Dono | `packages/juridico/src/triagem/mensagens.ts` |
| 09/12 | Espera para juntar mensagens, "digitando..." pela Evolution; ignora grupos, status e mensagens próprias; limite por número; idempotência pelo id da mensagem | Dono | `apps/web/lib/bot/` |
| 09/12 | Desfecho do bot no CRM: reunião → Qualificado; desqualificado/orientar empresa → Desqualificado com motivo de perda; humano/erro → equipe; tarefa de retorno às 9h do fuso da conta | PO (plano aprovado pelo dono em 09/12) | `packages/juridico/src/triagem/crm.ts`, `bot_atendimento_concluir` |
| 09/12 | CPF digitado vira `[CPF]` na conversa e vai cifrado para `dado_sensivel`; laudo só cifrado, fora do estado e dos campos; chave em `DADOS_SENSIVEIS_CHAVE` | PO (regra 6) | `packages/juridico/src/triagem/ia.ts` (`separarCpf`), `bot_atendimento_guardar_sensivel` |
| 09/12 | `conectar-whatsapp.ps1` passa a ser versionado com o mesmo nome; o dono renomeia o local antes do `git pull` | Dono | `infra/local/conectar-whatsapp.ps1`, `infra/local/README.md` |
| 09/12 | Textos do bot aprovados (exceto os de "não entendi"): assistente Deyzi, assistente virtual; "Obrigada" no feminino; sem referências religiosas ("Que notícia boa!"); BPC sem laudo com retorno combinado em 2 meses; textos novos do WhatsApp | Dono | `packages/juridico/src/triagem/mensagens.ts`, `packages/juridico/tests/mensagens.spec.ts` |
| 09/12 | Nome do escritório nos textos configurável por conta (`canal_whatsapp.nome_escritorio`, vazio = nome da conta); conta mestre: "Colares Assessoria Jurídica" | Dono | `bot_atendimento_contexto`, `packages/db/seed/colaresjur/config.ts` (`NOME_ESCRITORIO`) |
| 09/12 | Todo contato novo que manda mensagem vira lead na primeira mensagem (nome do perfil, telefone, origem "WhatsApp (tráfego pago)"), com o bot ligado ou não | Dono | `bot_atendimento_receber`, `packages/juridico/src/triagem/crm.ts` (`ORIGEM_DO_LEAD`) |
| 09/12 | Atendimento no funil Comercial com o benefício assim que o assunto aparece; etapas: "Triagem pelo bot" (em triagem e abandono), "Qualificado" (reunião, para o advogado), "Com a equipe" (humano, etapa nova no seed), "Desqualificado" (perdido, motivo do desfecho como motivo da perda) | Dono | `packages/db/seed/colaresjur/config.ts`, `packages/juridico/src/triagem/crm.ts` (`ETAPA_DO_RESULTADO`) |
| 09/12 | Abertura da Deyzi com as opções no 1º balão e aviso LGPD curto no 2º | Dono | `packages/juridico/src/triagem/mensagens.ts` (PR #27) |
| 09/12 | Origem do lead pelo anúncio (Meta Ads × WhatsApp orgânico); "Jornada" no lugar de "Atendimentos"; resultado da triagem como Qualificado, Desqualificado ou Com a equipe | Dono | PR #29 |
| 09/12 | Visual soft UI claro com gradiente só no cobalto da marca | Dono | canvas de protótipos; PR #30 |
| 11/12 | Vidro líquido simulado em CSS nas peças de destaque; biblioteca WebGL depois, só nas abas, com CSS de plano B | Dono | `apps/web/app/globals.css` (`vidro`), `abas-vidro.tsx`; PR #31 |
| 11/12 | Logo do escritório no banco (`conta.logo`, data URL reduzida a 256 px), sem Storage; só PNG/JPEG/WebP guardados | Dono | `supabase/migrations/20261211120100_conta_logo_regras.sql`, `logo-conta.tsx`; PR #32 |
| 11/12 | Visual do app segue a prancha "Proposta Liquid Glass" do canvas, valores copiados 1:1 | Dono | `apps/web/app/globals.css`; PR #33 |
| 13/12 | Modelo de consultoria: implantação única + horas, uma instância por cliente, independência do cliente | Dono | `docs/core/tese-de-produto.md` ("Modelo de entrega"); PR #35 |
| 13/12 | Consultoria como Tech Provider da Meta; Conector só na implantação; CRM do cliente opera sozinho | Dono | `docs/core/tese-de-produto.md`; `docs/planejamento/` (E19); PR #35 |
| 13/12 | WhatsApp oficial ou Evolution escolhido na implantação; guardrails de uso no código | Dono | `docs/planejamento/` (E19); PR #35 |
| 13/12 | F3 com fontes plugáveis; n8n agenda e TypeScript decide; requerimento INSS com conferência assistida (sem API pública) | Dono | `docs/planejamento/` (revisão 13/12); PR #35 |
| 15/12 | Opção 3 da Deyzi: planejamento previdenciário, qualificado na hora, sem perguntas, com tarefa de contato no mesmo dia | Dono | `packages/regras/src/planejamento.ts`, `packages/juridico/src/triagem/`; PR #36 |
| 16/12 | Instagram e Facebook na caixa de Conversas por app da Meta no portfólio do cliente (sem Tech Provider); Deyzi nas três redes; equipe responde pelo CRM | Dono | `apps/web/lib/bot/meta.ts`, `supabase/migrations/20261216120100_conversa_redes.sql`; PR #37 |
| 16/12 | Planejamento previdenciário: Deyzi faz 3 perguntas informais (idade, tempo estimado, servidor público), sem preço nem estimativa; ninguém é descartado; a equipe vende o relatório (R$ 300 / R$ 2.000) | Dono | `packages/regras/src/planejamento.ts`, `docs/roteiros.md`; PR #39 |
| 16/12 | Agenda (E12) antecipada para a F1: Deyzi oferece 3 horários livres do Google Agenda do advogado e marca reunião online e gratuita (Google Meet); cliente convidado pelo e-mail que dá à Deyzi; para o Google só nomes e texto genérico | Dono | `packages/juridico/src/agenda/horarios.ts`, `apps/web/lib/agenda/`; PR #40 |
| 18/12 | Modo de atendimento por pessoa: Manual (CRM prepara, pessoa envia) ou Autônomo (CRM faz sozinho, começando pela saudação ao assumir); textos padrão pessoais ou da equipe | Dono | `apps/web/lib/api/recursos/textos.ts`; PR #43 |
| 18/12 | Follow-up: devolver ao bot; 3 lembretes de 24 h por padrão, configuráveis por funil; sem resposta, encerra e atendimento Perdido; respondeu, a Deyzi retoma | Dono | `apps/web/lib/atendimento/follow-up.ts`, `Bot.followUps`; PR #44 |
| 18/12 | Visual grafite + violeta no lugar do vidro; menu lateral; Kit de Marca com cor por conta aplicada em todas as telas; Início com números reais (`GET /inicio/resumo`), card sem dado zerado | Dono | `apps/web/app/globals.css`, `apps/web/lib/tema.ts`, `secao-marca.tsx`, `lib/api/recursos/inicio.ts`; PR #48 |
| 18/12 | Fim do planejamento sem agenda: um balão curto com o nome que já pergunta o dia e o horário; "Anotado!" quando a pessoa responde | Dono | `packages/juridico/src/triagem/mensagens.ts` (`DESFECHO_PLANEJAMENTO`, `depoisDoPlanejamento`); PR #49 |
| 18/12 | Só menu no topo; telas seguem as pranchas do canvas; mudança visual só com comparação lado a lado antes do merge | Dono | `menu-superior.tsx`, telas de `(juridico)/(app)`; PR #50 |
| 18/12 | Migração de PC por pacote (`exportar.ps1`/`importar.ps1`), com o PC antigo parado antes do novo subir e a sessão do WhatsApp no pacote | Claude (pedido do dono) | `infra/local/MIGRAR.md`; PR #52 |
| 21/12 | Recepção da Deyzi em 1 balão; perguntas abertas, lista numerada só quando não entende; emojis 😊 e 🔒; aviso LGPD curto (versão `2026-12-21.1`) | Dono | `packages/juridico/src/triagem/mensagens.ts`; PR #53 |
| 21/12 | Etapa do funil no topo da conversa; desqualificar usa os mesmos motivos de perda da ficha do atendimento | Dono / Claude | `conversas/seletor-etapa.tsx`, `lib/funil.ts`; PR #54 |
| 22/12 | Cartão da Jornada mostra rede, tempo e situação (sem valor e data); "respondeu há X" no lugar de "Pergunta X de Y" | Dono | `atendimentos/tela-atendimentos.tsx`, `lib/jornada.ts`; PR #55 |
| 23/12 | Entrega sob medida com pagamento único, na infraestrutura do cliente; nenhum custo mensal obrigatório (regra 12); contas no nome do cliente; garantia e depois horas | Dono | `CLAUDE.md`, `docs/core/tese-de-produto.md` ("Revisão 23/12"), `docs/entrega/caderno-de-entrega.md`; PR #56 |
| 23/12 | Assistente com IA em duas camadas (comandos fixos sem IA; IA como reserva, fornecedor trocável, chaves do cliente) | Dono / Claude | `docs/planejamento/` (E21); PR #56 |
| 27/12 | Ordem: DJEN e diários, assistente, honorários (só campos); Diário do Amazonas só se o DJEN deixar buraco; busca no agendador do app | Dono / Claude | `docs/planejamento/` (Revisão 27/12); PR #57 |
| 27/12 | Regra 13: setup fácil (configuração na tela; segredo pelo setup ou guia; caderno de entrega) | Dono | `CLAUDE.md`; PR #57 |
| 27/12 | Andamento pelo DataJud junto com o DJEN no mesmo PR; consulta uma vez por dia; chave pública do CNJ no `.env` | Dono / Claude | `lib/processos/datajud.ts`, `infra/local/README.md` (passo 15); PR #57 |
| 27/12 | Assistente: botão flutuante com notinha, camada 1 sem IA com confirmação, auditoria com origem; tarefa sem hora = dia inteiro; desqualificar liberado | Dono | `_componentes/assistente.tsx`, `lib/assistente/interpretar.ts`; PR #58 |
| 27/12 | Assinatura grátis no modelo LinkLei (avançada, evidências em cadeia de hash, arquivos cifrados no Postgres); gov.br, lacre, carimbo e selo ICP como opcionais no PR seguinte; sem logotipos do ITI/ICP | Dono / Claude | `lib/assinatura/`, `infra/local/README.md` (passo 16); PR #59 |
| 30/12 | Setup e início automático reiniciam o kong no fim; IA da Deyzi passa para `openai/gpt-oss-120b` (Groq desligou o llama 3.3) | Dono / Claude | `infra/local/setup.ps1`, `lib/bot/groq.ts`; PR #60 |
