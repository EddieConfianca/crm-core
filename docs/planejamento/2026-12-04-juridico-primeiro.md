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
| F5 Previdenciário e Core | Diferencial e kit reutilizável | Leitura de CNIS, acompanhamento no INSS, extração do Core genérico, kit de implantação na infraestrutura do cliente, API oficial do WhatsApp como opção | Primeiro cliente externo |

### Épicos novos

- J0 Estratégia jurídico-primeiro (este registro).
- E7 Infra Oracle (F0) — inalterado.
- E8 Bot no ar (F1): orquestrador de conversa no app (portar o motor de diálogo da demo), Groq só como apoio de interpretação, regra de só atender contato novo, assumir conversa, n8n + Evolution.
- E10 Telas do MVP (F1): Início, Negócios, Conversas, Contatos/ficha, Atividades, Configurações (membros, funis, etapas, lápis).
- E11 Operação do piloto (F1): número novo, textos aprovados pelo advogado, aviso LGPD, treinamento da equipe, piloto fechado e aberto.
- E9 Assinatura digital (F2) — inalterado.
- E12 Agenda (F2; **antecipada para a F1 em 16/12**): Google Agenda OAuth por usuário, reuniões criadas pelo bot (Deyzi oferece horários e marca com Google Meet, PR #40), aba Agenda.
- E13 Processos e intimações (F3): cadastro de processo por número CNJ, movimentações pela API DataJud, intimações pelo DJEN por OAB, deduplicação, vínculo com negócio.
- E14 Prazos (F3): cálculo em dias úteis com feriados nacionais e forenses por tribunal, auditoria do cálculo, agenda de audiências e perícias, alertas no WhatsApp da equipe.
- E15 Financeiro (F4): honorários contratuais e de êxito, cobrança Pix (Cora), destaque de honorários em RPV, conciliação.
- E16 Página do cliente (F4): link seguro por caso, status em linguagem simples.
- E17 Previdenciário (F5): leitura do CNIS em PDF, períodos e qualidade de segurado, acompanhamento de requerimento no INSS.
- E18 Extração do Core (F5): separar núcleo genérico, repositório próprio e kit de implantação por cliente (sem cobrança recorrente; ver "Revisão 23/12").

### Marcos

| Marco | Fase | Status |
| --- | --- | --- |
| M7 CRM no ar no domínio | F0 | feito em 08/12 (PC do escritório + Cloudflare Tunnel) |
| M8 Bot respondendo no número novo (piloto fechado) | F1 | feito em 09/12 (Deyzi, produção direta) |
| M9 MVP lançado: bot + CRM com leads reais | F1 | em andamento (leads reais desde 09/12; medir 30 dias) |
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
- F5: extração de texto de PDF (e OCR se o CNIS vier escaneado), API oficial do WhatsApp (Cloud API) como opção paga pelo cliente direto à Meta.

Custo previsto até F4: perto de zero (domínio e chip). A F5 introduz custos por cliente (IA paga, API oficial do WhatsApp).

### Revisão 13/12: o que mudou desde 04/12

- **F0:** a Oracle foi abandonada (07/12). O servidor é o PC Windows do escritório com Docker
  Desktop e Cloudflare Tunnel (`infra/local/`); plano B Hostinger. Backup diário às 18:00,
  inicialização automática no logon e monitor de disponibilidade a cada 10 min (GitHub Actions +
  Resend).
- **F1:** bot Deyzi no ar desde 09/12 pela Evolution API; IA (Groq) só extrai dados, o motor de
  regras decide. Telas do MVP, recuperação de senha, origem do lead por anúncio, visual soft UI
  com vidro líquido e logo do escritório entregues (PRs #21 a #34). Próximo no bot: funis por
  benefício, mensagem final com agenda e "agente com trilhos" (base de conhecimento aprovada).
- **Modelo de negócio:** o CRM é a porta de entrada de uma consultoria de automação, com uma
  instância por cliente e independência total do cliente (ver `docs/core/tese-de-produto.md`,
  "Modelo de entrega"). Isso troca o "SaaS multi-cliente" da F5 por "kit + implantação por
  cliente".
- **Épico novo E19 WhatsApp oficial (antes do primeiro cliente externo):** consultoria vira Tech
  Provider da Meta; dois produtos de WhatsApp escolhidos na implantação (oficial pela Meta ou não
  oficial pela Evolution); Conector de implantação (Embedded Signup) que nunca fica no caminho das
  mensagens; webhook direto para a instância do cliente; guardrails de uso no código (receptivo
  por padrão, consentimento, limites por dia e por minuto, sem disparo em massa, marketing
  desligado, pausa automática por qualidade, auditoria). Piloto: migrar a ColaresJur da
  Evolution para a API oficial. Pré-requisito: CNPJ, site e política de privacidade da
  consultoria.
- **F3 detalhada:**
  - Fontes plugáveis com o mesmo formato de saída: DJEN (intimações por OAB, grátis), DataJud
    (movimentações, grátis, com atraso), Infosimples por tribunal (pago, só quando precisar de
    detalhe ou tempo real) e lançamento manual de primeira classe.
  - O n8n só agenda (2× por dia, com nova tentativa e alerta); a lógica fica em TypeScript no app
    e o cálculo de prazo em `packages/juridico`, com teste para cada caso. Sem Python.
  - Lacunas que DataJud e DJEN não cobrem: intimação pessoal ou só no sistema do tribunal,
    segredo de justiça, audiência e perícia só nos autos, tribunais fora do PJe. Cobertura: painel
    de conferência por processo mostrando a fonte e a última checagem.
  - **Meu INSS não tem API pública** (pesquisa de 12/12). Requerimento INSS entra na F3 como peça
    própria (protocolo, serviço, DER, status, última conferência), com fila "conferir hoje",
    exigência virando tarefa com prazo de 30 dias, a Deyzi perguntando à cliente se chegou
    mensagem do INSS e sinais automáticos onde existem (BPC no Portal da Transparência; fase
    judicial pelo DJEN/DataJud). Sem robô no gov.br do cliente. A leitura do CNIS segue na F5.
  - Primeiro passo da F3: levantar com a ColaresJur o que o LinkLei entrega hoje e o que a equipe
    ainda confere na mão.

### Revisão 23/12: modelo de entrega e pedidos novos

- **Modelo de entrega:** pagamento único, infraestrutura do cliente e nenhum custo mensal
  obrigatório (`docs/core/tese-de-produto.md`, "Revisão 23/12"; regra 12 do `CLAUDE.md`). A
  linha "Custo previsto" acima vale assim: o custo que existir é do cliente, pago direto ao
  fornecedor, e sempre opcional.
- **Pedidos do Dr. Antonio (áudios de 23/12), propostos e ainda sem ordem aprovada:**
  - **E20 Honorários por serviço:** regra de honorários em cada benefício (percentual, base,
    parcelas vincendas, texto para o cliente), copiada para o atendimento quando o caso é
    criado e editável caso a caso; a Deyzi responde sobre honorários com o texto aprovado, sem
    calcular valor nem prometer resultado. Base para a projeção de recebíveis da F4.
  - **DJEN antecipado** da F3 (E13): o advogado diz que é o que mais precisa. O TJAM conta prazo
    pelo DJEN desde 16/05/2025, então o Diário estadual provavelmente não precisa de captura
    separada (confirmar com ele).
  - **Entrada pelo relatório** (Drive/Gemini/videochamada): colar ou subir o relatório; a IA só
    sugere campos e a equipe confere antes de salvar. CPF e dados de saúde nunca vão para IA de
    fora.
  - **Caso "Tipo — Nome"**, área e descrição vinda do relatório.
  - **Financeiro (F4):** alvarás e recebíveis, depois da reunião sobre a regra de honorários
    (30% + 12 vincendas nos benefícios de trato sucessivo; só 30% no salário-maternidade).
- **E21 Assistente (proposto):** painel de chat no CRM em duas camadas. Camada 1: comandos fixos
  interpretados em código, sem IA (ex.: "tarefa para reabordar a Maria dia 03/01/2027", mover de
  etapa, leads da semana, agenda de amanhã). Camada 2: IA só quando a camada 1 não entende ou
  para análises abertas, com fornecedores trocáveis por configuração (Groq com chave própria,
  separada da Deyzi; Cloudflare Workers AI; modelo local na placa de vídeo). Age com o login de
  quem usa, toda ação que muda dado pede confirmação, auditoria "via Assistente", CPF e saúde
  nunca vão para a IA. Lista de comandos da camada 1 a aprovar antes do código.

### Revisão 27/12: ordem aprovada e DJEN em andamento

- **Ordem aprovada pelo dono:** 1) DJEN, outros diários e atualização de processos (E13);
  2) Assistente (E21); 3) Honorários por serviço (E20), só os campos e a configuração, sem valores
  calculados. Depois: Assinatura (E9) no modelo dos comprovantes do LinkLei (selfie, nome digitado
  ou desenhado, geolocalização, IP, aparelho, hash do documento e das evidências, link público de
  verificação; selo ICP-Brasil opcional, com certificado e-CNPJ em nome do escritório).
- **E13 PR 1 e 2 juntos (#57, a pedido do dono):** andamento pelo DataJud (movimentações,
  fases do processo, página do processo, cartão Processos na ficha, chave pública no `.env`).
- **E13 PR 1:** advogados monitorados, busca no DJEN a cada 6 h pelo agendador do app (não
  pelo n8n), caixa "Publicações" com vínculo ao caso e tarefa de aviso. A consulta pública do DJEN
  por OAB respondeu do PC do escritório em 27/12 (63 publicações em dezembro).
- **Diário do Amazonas:** só o DJEN no começo. Teste de 3 a 4 semanas com o Dr. Antonio olhando o
  diário estadual em paralelo; se aparecer algo só lá, entra como segunda fonte (o formato já junta
  fontes pela chave).
- **Regra 13 nova** no `CLAUDE.md`: setup fácil (configuração na tela; segredo pelo setup ou guia,
  no caderno de entrega).

### Revisão 27/12 (tarde): assistente

- **E21 camada 1 (#58):** botão flutuante no canto inferior direito (notinha no hover, Ctrl+K),
  painel de conversa, os 12 comandos aprovados sem IA, cartão de confirmação, auditoria "via
  Assistente". Decisões do dono: tarefa sem hora fica para o dia inteiro; desqualificar pelo
  assistente liberado.
- **E21 camada 2 (próximo PR):** IA só quando a camada 1 não entende, traduzindo para os mesmos
  comandos (sempre com confirmação). Fornecedor no `.env` (endereço, modelo e chave no formato
  OpenAI, que servem para Groq, Cloudflare Workers AI e modelo local).

### Revisão 27/12 (noite): assinatura no modelo LinkLei

- **E9 (#59), tudo grátis:** assinatura eletrônica avançada própria. Escritório envia pela ficha
  (contrato, procuração, declaração; modelos editáveis em Configurações); cliente assina pelo
  celular com código no WhatsApp (ou e-mail), selfie, nome digitado ou desenhado e localização;
  escritório assina o contrato depois; PDF com página "Certificado de evidências" (hashes, linha do
  tempo, QR) e página pública de verificação. Arquivos cifrados no Postgres (vão no backup).
- **Próximo PR (#60), opcionais:** assinar pelo gov.br (cliente devolve o PDF assinado no app gov.br
  e o CRM confere), lacre do PDF com certificado próprio do escritório, carimbo de tempo gratuito e
  selo ICP-Brasil com e-CNPJ A1 do escritório (só se configurado).
- **Camada 2 do assistente (IA)** ficou para depois, a pedido do dono.
