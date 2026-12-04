## Replanejamento 04/12: CRM Jurídico primeiro, Core depois

Decisão do dono (04/12): o produto segue como CRM Jurídico (vertical previdenciário da ColaresJur) até o lançamento; o Core genérico vem depois, extraído dele. Prioridade do advogado-chefe: sair com chatbot + CRM o mais rápido possível. O resto fica para fases futuras.

Fork: por ora o jurídico segue neste repositório; código só do jurídico vai para packages/juridico e apps/web/app/(juridico). O repositório separado do Core é criado na Fase 5, quando o Core for vendido. Assim não há dois repositórios para manter durante o MVP.

### Fases de lançamento

| Fase | Entrega | Inclui | Critério para avançar |
| --- | --- | --- | --- |
| F0 Infra | CRM no ar com link | Oracle, domínio, HTTPS, Supabase, app, backups, monitoramento | Login da ColaresJur funcionando no domínio |
| F1 MVP | Chatbot + CRM | Bot de triagem no WhatsApp, Conversas com assumir, Negócios (kanban, seletor de funis, lápis), Contatos e ficha com triagem, Atividades, Início, Configurações mínimas, automações por seed, aviso LGPD | Piloto fechado 1 semana sem erro de regra; depois tráfego real |
| F2 Fechamento | Contrato sem sair do WhatsApp | Assinatura digital própria, geração de contrato, Google Agenda para reuniões | Contrato assinado de ponta a ponta |
| F3 Processos | Substituir o LinkLei | Processos (DataJud), intimações (DJEN), prazos com calendário forense, agenda de audiências e perícias, alertas | Equipe deixa de abrir o LinkLei |
| F4 Financeiro e cliente | Cobrança e transparência | Financeiro (Pix Cora, honorários, destaque de RPV), página do cliente, relatórios | Honorário recebido pelo CRM |
| F5 Previdenciário e Core | Diferencial e SaaS | Leitura de CNIS, acompanhamento no INSS, extração do Core genérico, multi-cliente com API oficial do WhatsApp | Primeiro cliente externo |

### Épicos novos

- J0 Estratégia jurídico-primeiro (este registro).
- E7 Infra Oracle (F0) — inalterado.
- E8 Bot no ar (F1): orquestrador de conversa no app (portar o motor de diálogo da demo), Groq só como apoio de interpretação, regra de só atender contato novo, assumir conversa, n8n + Evolution.
- E10 Telas do MVP (F1): Início, Negócios, Conversas, Contatos/ficha, Atividades, Configurações (membros, funis, etapas, lápis).
- E11 Operação do piloto (F1): número novo, textos aprovados pelo advogado, aviso LGPD, treinamento da equipe, piloto fechado e aberto.
- E9 Assinatura digital (F2) — inalterado.
- E12 Agenda (F2): Google Agenda OAuth por usuário, reuniões criadas pelo bot.
- E13 Processos e intimações (F3): cadastro de processo por número CNJ, movimentações pela API DataJud, intimações pelo DJEN por OAB, deduplicação, vínculo com negócio.
- E14 Prazos (F3): cálculo em dias úteis com feriados nacionais e forenses por tribunal, auditoria do cálculo, agenda de audiências e perícias, alertas no WhatsApp da equipe.
- E15 Financeiro (F4): honorários contratuais e de êxito, cobrança Pix (Cora), destaque de honorários em RPV, conciliação.
- E16 Página do cliente (F4): link seguro por caso, status em linguagem simples.
- E17 Previdenciário (F5): leitura do CNIS em PDF, períodos e qualidade de segurado, acompanhamento de requerimento no INSS.
- E18 Extração do Core (F5): separar núcleo genérico, repositório próprio, planos e cobrança do SaaS.

### Marcos

| Marco | Fase | Status |
| --- | --- | --- |
| M7 CRM no ar no domínio | F0 | pendente |
| M8 Bot respondendo no número novo (piloto fechado) | F1 | pendente |
| M9 MVP lançado: bot + CRM com leads reais | F1 | pendente |
| M10 Primeiro contrato assinado pelo CRM | F2 | pendente |
| M11 Intimações e prazos no CRM (LinkLei desligado) | F3 | pendente |
| M12 Primeiro honorário recebido pelo CRM | F4 | pendente |
| M13 Core extraído e primeiro cliente externo | F5 | pendente |

### Infraestrutura e tecnologia por fase

- F0: VM Oracle Always Free ARM (conta PAYG, alerta de orçamento R$ 1), Docker Compose, Caddy (HTTPS automático), Supabase self-hosted, app Next.js standalone, backup diário pg_dump para Object Storage da Oracle + cópia externa, monitor de disponibilidade gratuito, SMTP gratuito para e-mails de login, domínio próprio com DNS (Cloudflare gratuito), GitHub Actions para deploy.
- F1: Evolution API + Redis (Baileys só na conta mestre), n8n self-hosted, chave Groq (Zero Data Retention), chip novo para o número do bot, pgcrypto para dados sensíveis.
- F2: geração de PDF no servidor, carimbo de tempo (OpenTimestamps ou TSA RFC 3161 gratuita), armazenamento de evidências por 5 anos, Google Cloud OAuth (Agenda).
- F3: API pública DataJud (chave pública do CNJ; só metadados, sem segredo de justiça), consulta ao DJEN por OAB (comunica.pje.jus.br), agendador de jobs (pg_cron ou n8n), tabela de feriados forenses por tribunal mantida pelo escritório.
- F4: API da Cora (Pix e webhooks), relatórios.
- F5: extração de texto de PDF (e OCR se o CNIS vier escaneado), API oficial do WhatsApp (Cloud API) para clientes externos, cobrança do SaaS.

Custo previsto até F4: perto de zero (domínio e chip). A F5 introduz custos por cliente (IA paga, API oficial do WhatsApp).
