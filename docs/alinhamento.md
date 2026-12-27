# CRM Core × Automação ColaresJur — Alinhamento técnico

Nov 30, 2026 · @Jonas

> **Revisão 23/12/2026.** O CRM não é vendido como SaaS: é entregue sob medida pela consultoria,
> com pagamento único, na infraestrutura do cliente e sem custo mensal obrigatório. Onde este
> documento fala em "SaaS", "plano" ou "operação vendável", leia "kit reutilizável instalado em
> cada cliente" (ver `docs/core/tese-de-produto.md`, "Revisão 23/12").
>
> **Estado em 13/12/2026.** Hospedagem: PC do escritório (ver a nota em "Hospedagem").
> WhatsApp: a ColaresJur usa a Evolution API desde 09/12; o plano para clientes externos é a API
> oficial com a consultoria como Tech Provider, ou a Evolution como opção mais barata, escolhida
> na implantação (ver `docs/core/tese-de-produto.md`, "Modelo de entrega", e o plano em
> `docs/planejamento/`).

## Veredito

A documentação do CRM Core serve como base sem reescrita: contato com telefone normalizado como chave, negócio = contato + serviço + etapa, auditoria, RLS e automações com webhook já cobrem a maior parte do que a automação precisa. Antes de codar, seis ajustes:

1. Bot, conversa e assinatura ficam num **módulo separado** no mesmo banco, porque a tese do produto exclui bot e interpretação de conversa do core.
2. **Busca exata por telefone**, tratando o 9º dígito que o WhatsApp às vezes omite.
3. **Autenticação de integração** por chave de API da conta, para o n8n chamar o CRM sem login de usuário.
4. **Campo de responsável no negócio**: a API e a lista de features usam, mas o schema não tem.
5. **Dados sensíveis** (CPF, saúde) não podem ficar em campo personalizado de texto aberto.
6. **Hospedagem:** o plano gratuito da Vercel não permite uso comercial; o app vai para o servidor Oracle.

## O que já encaixa

| Necessidade da automação | Recurso do CRM Core |
| --- | --- |
| Saber se o número já fez contato | Telefone é a chave principal; índice único por conta + DDD + telefone normalizado |
| Lead criado pelo WhatsApp | Origem `whatsapp` já existe; `origem_detalhe` guarda o roteiro (ex.: `bot:salario_maternidade`) |
| Um lead por benefício | Negócio = contato + serviço + etapa; cada benefício vira um serviço |
| Funil comercial e funil operacional | Múltiplos pipelines, até 9 etapas cada |
| Dados da triagem no lead | Campos personalizados em negócio (texto, número, data, booleano, seleção) |
| Contrato assinado no caso | Anexos de até 10 MB em negócio |
| Avisar o n8n quando algo muda | Automação com ação `webhook` e gatilhos como `negocio.ganho` e `negocio.etapa_alterada` |
| Tarefa para o advogado júnior | Ação `criar_tarefa` em automação |
| Rastrear o que o bot fez | Auditoria de todas as alterações e tabela `evento` |
| Reunião no Google Agenda | Integração OAuth por usuário; antecipada para a F1 em 16/12: a Deyzi oferece horários e marca com Google Meet (PR #40) |

## Conflito com a tese do produto

A tese do CRM Core diz que “bot de WhatsApp e API oficial”, “inbox unificado” e “interpretar conversas” estão fora do MVP e entre os não objetivos. A automação da ColaresJur precisa exatamente disso.

**Decisão proposta: o core continua genérico; o que é do escritório vira módulo.**

- **Módulo Atendimento** (conversa, mensagem, triagem, consentimento) e **Módulo Assinatura** (documento, envelope, eventos, evidência) vivem no mesmo banco, com as mesmas convenções (`conta_id`, RLS, snake_case), mas em arquivos de schema próprios.
- O módulo conversa com o core só por API: cria contato, negócio, atividade, nota, valores de campos e anexo. O core não conhece o bot.
- Vantagem: o CRM Core segue vendável para outros clientes sem carregar regras previdenciárias; a ColaresJur vira o primeiro “vertical”, que a própria tese prevê para depois.

## Operação vendável: multi-tenant também nos módulos

Como o CRM **e a automação** serão vendidos, os módulos seguem a mesma regra do core: tudo por conta. O princípio: **roteiros e configurações são dados de cada conta; regras de cálculo são código versionado e testado.** Assim um novo cliente ganha um roteiro sem deploy, e um cálculo jurídico errado não nasce de uma edição na tela.

| Tabela nova | Para quê |
| --- | --- |
| `conta_modulo` | Quais módulos cada conta contratou (atendimento, assinatura) |
| `canal_whatsapp` | Número e instância da Evolution de cada conta; o n8n descobre a conta pela instância que recebeu a mensagem |
| `roteiro_versao` | Roteiro de triagem por conta, versionado; publicado não se edita; aprovado por um advogado |
| `config_ia` | Provedor e modelo de IA por conta; chave do cliente cifrada, se ele trouxer a própria |
| `uso_diario` | Triagens, mensagens, tokens e assinaturas por dia, para cobrar e para vigiar limites |

**Conta mestre:** a ColaresJur é a primeira conta, no plano novo `interno` (sem limites, fora da tela de planos).

**Um fluxo do n8n para todas as contas,** parametrizado pela conta. Nunca um fluxo copiado por cliente: vira manutenção impossível.

**Dois alertas para vender:**

1. **WhatsApp não oficial não serve para clientes.** A conta mestre pode testar com a Evolution no modo não oficial; clientes pagantes usam a API oficial pela mesma Evolution (`conector = evolution_cloud`). Vender um serviço que pode derrubar o número do cliente é risco comercial e contratual.
2. **O limite gratuito do Groq é da organização, não da conta.** Com dois ou três clientes ele acaba. A partir do primeiro cliente pagante: plano pago de IA embutido no preço, ou o cliente traz a própria chave (`config_ia`).

## Ajustes no core

| # | Ajuste | Por quê | Prioridade |
| --- | --- | --- | --- |
| 1 | Rota `GET /contatos/por-telefone?numero=` com busca exata | `GET /contatos?q=` é busca textual; o bot precisa de resposta exata: existe ou não | Semana 1 |
| 2 | Normalização aceita o número no formato do WhatsApp (`55` + DDD + número) e testa com e sem o 9º dígito | Algumas contas antigas chegam pelo WhatsApp sem o 9; sem esse cuidado, um cliente antigo vira “contato novo” e o bot o atende | Semana 1 |
| 3 | Tabela `chave_api` (hash, escopos, revogação) e rotas `/integracoes/atendimento/*` | A API prevê JWT de usuário; o n8n precisa de credencial própria, revogável e limitada | Semana 1 |
| 4 | Coluna `responsavel_id` em `negocio` (e em `contato`) | Filtro `responsavelId`, feature “filtrar por responsável” e ação `atribuir_usuario` já existem, mas o schema não tem o campo | Semana 1 |
| 5 | Usuário de sistema “Bot” para autoria | `criado_por` e auditoria precisam mostrar que foi o bot, não ficar nulos | Semana 1 |
| 6 | Dados sensíveis fora de campo personalizado | Campo personalizado é texto aberto; CPF e dados de saúde ficam no módulo, criptografados (pgcrypto) | Semana 2 |
| 7 | Limite de automações | O plano free permite 3 automações ativas; a ColaresJur entra como conta mestre no plano novo `interno`, sem limites | Configuração |

## Hospedagem: tudo no servidor Oracle

> **Revisto em 07/12:** a Oracle travou o upgrade e ficou sem capacidade (conta cancelada). O
> servidor do piloto passou a ser o PC Windows do escritório com Docker Desktop e Cloudflare
> Tunnel (`infra/local/`); Hostinger mensal é o plano B. O resto desta seção (Vercel fora,
> backup, e-mail, monitoramento) continua valendo. Ver `docs/log-desenvolvimento.md` (E7).

Decisão: Supabase auto-hospedado no Oracle, junto com o app, o n8n e a Evolution. A Vercel Hobby fica fora porque é restrita a uso pessoal não comercial ([Vercel](https://vercel.com/docs/limits/fair-use-guidelines.md)).

**Cabe na máquina gratuita, com folga pequena.** O Supabase auto-hospedado pede no mínimo 4 GB de RAM e 2 núcleos, recomendado 8 GB e 4 núcleos ([Supabase](https://supabase.com/docs/guides/hosting/docker)); parado, usa perto de 3 GB ([SSD Nodes](https://www.ssdnodes.com/learn/self-host-supabase)).

| Serviço | RAM estimada |
| --- | --- |
| Supabase (cerca de 14 contêineres) | 3–4 GB |
| n8n | 0,5–1 GB |
| Evolution API + Redis | 0,5–1 GB |
| App Next.js | 0,5 GB |
| Proxy HTTPS (Caddy) e sistema | 0,5 GB |
| **Total** | **5–7 GB de 12 GB** |

**Recomendação forte: converter a conta Oracle para pague-pelo-uso (PAYG), mantendo custo zero.**

- Máquina gratuita parada pode ser recolhida: a Oracle considera ociosa a instância que, por 7 dias, fica abaixo de 20% de CPU, rede e memória ([Oracle](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm)). Contas convertidas não sofrem isso ([Oracle Community](https://community.oracle.com/CustomerConnect/discussion/663398/compute-instance-idle)).
- Contas PAYG continuam usando 4 núcleos e 24 GB sem custo, enquanto contas só gratuitas caíram para 2 e 12 ([InfoQ](https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/)).
- Cuidado: criar alerta de orçamento de R$ 1 no painel da Oracle para pegar qualquer recurso pago criado por engano.

**O que o auto-hospedado exige de nós**

- **Backup:** `pg_dump` diário + cópia dos arquivos para o armazenamento de objetos da Oracle e uma segunda cópia fora da Oracle. Teste de restauração uma vez por mês.
- **E-mail:** o Supabase auto-hospedado não envia e-mails de login e recuperação sozinho; precisa de um serviço SMTP com plano gratuito.
- **Monitoramento:** verificador de disponibilidade gratuito chamando `/health` a cada 5 minutos, com alerta por e-mail e WhatsApp.
- **Atualizações:** janela mensal para atualizar Supabase, n8n e Evolution, sempre depois do backup.
- **Ponto único de falha:** uma máquina só. Aceitável no MVP; com clientes pagando, separar banco e aplicação.

## Configuração da conta ColaresJur

Tudo abaixo é dado de configuração da conta, sem código novo. Entra num seed específico da ColaresJur (o trigger de cadastro cria o funil genérico de 6 etapas; o seed renomeia e completa).

**Serviços (rótulo “Área” → “Benefício”):** Salário-maternidade, BPC/LOAS, Auxílio-acidente, Benefício por incapacidade, Aposentadoria.

**Pipelines**

| Pipeline | Etapas (tipo) |
| --- | --- |
| Comercial (padrão) | Triagem pelo bot → Qualificado → Reunião agendada → Contrato enviado → Contrato assinado (ganha) → Desqualificado (perdida) → Não fechou (perdida) |
| Operação | Documentação → Protocolado no INSS → Em exigência → Perícia agendada → Ação judicial → Concedido (ganha) → Encerrado sem êxito (perdida) |

Sete etapas em cada, dentro do limite de 9.

**Campos personalizados (em negócio)**

| Campo | Tipo |
| --- | --- |
| Roteiro da triagem | Seleção |
| Resultado da triagem | Seleção: reunião, desqualificado, humano |
| Motivo do resultado | Texto |
| Data do parto ou nascimento | Data |
| Data da última demissão | Data |
| Recebeu seguro-desemprego | Booleano |
| Anos de carteira | Número |
| Pessoas na casa | Número |
| Renda familiar mensal | Número |
| Número do benefício (NB) | Texto |
| Número do processo | Texto |

CPF e informações de saúde (laudo, diagnóstico) não entram aqui: ficam criptografados no módulo Atendimento.

**Automações**

| Gatilho | Condição | Ações |
| --- | --- | --- |
| `negocio.ganho` | Pipeline Comercial | Webhook ao n8n (cria o negócio no pipeline Operação e a ficha do LinkLei); tarefa para o júnior “Cadastrar no LinkLei e pedir documentos”, prazo 1 dia |
| `negocio.etapa_alterada` | Etapa = Reunião agendada | Webhook ao n8n (lembretes ao cliente) |
| `negocio.etapa_alterada` | Etapa = Contrato enviado | Webhook ao n8n (envia o link de assinatura) |
| `negocio.ganho` | Pipeline Operação | Tarefa para o advogado-chefe “Atender cliente: benefício concedido” |

**Especificação para o motor de automações** (como o time está construindo, vale definir agora): todo evento de negócio leva no payload `pipelineId`, `etapaId`, `etapaAnteriorId`, `servicoId`, `status` e `responsavelId`, e o `campo` de uma condição pode apontar para qualquer um deles. Com isso, “etapa = Reunião agendada no pipeline Comercial” é só uma condição com dois campos.

## Módulos novos: tabelas e rotas

O schema Drizzle e o SQL de policies seguem em arquivos anexos ao chat, no mesmo padrão da documentação do core.

**Tabelas**

| Módulo | Tabela | Para quê |
| --- | --- | --- |
| Atendimento | `conversa` | Uma por número; status bot, humano ou encerrada |
| Atendimento | `mensagem` | Histórico; `id_externo` único evita gravar a mesma mensagem duas vezes |
| Atendimento | `triagem` | Roteiro, etapa atual, campos extraídos, desfecho e versão das regras usada |
| Atendimento | `dado_sensivel` | CPF e dados de saúde cifrados (pgcrypto); só admin lê |
| Atendimento | `consentimento` | Aceite LGPD com versão do aviso e data |
| Assinatura | `documento_assinavel` | PDF congelado com hash; não aceita alteração |
| Assinatura | `envelope` + `envelope_documento` | Link de uso único (só hash do token), código de 6 dígitos, validade de 7 dias |
| Assinatura | `evento_assinatura` | Só inserção; cada evento guarda o hash do anterior |
| Assinatura | `evidencia_final` | PDF assinado, hash final, carimbo de tempo, data de guarda |
| Core | `chave_api` | Credencial do n8n, com escopos e revogação |

**Rotas de integração (chave de API, escopo `atendimento`)**

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/integracoes/atendimento/contato?numero=` | Existe ou não; usa a busca com e sem o 9º dígito |
| POST | `/integracoes/atendimento/conversas` | Cria contato (origem `whatsapp`), negócio na etapa “Triagem pelo bot” e conversa, numa transação |
| POST | `/integracoes/atendimento/conversas/:id/mensagens` | Grava mensagem (idempotente por `id_externo`) |
| PATCH | `/integracoes/atendimento/triagens/:id` | Atualiza etapa e campos |
| POST | `/integracoes/atendimento/triagens/:id/concluir` | Grava desfecho, preenche campos personalizados, move a etapa, cria nota-resumo e dispara evento |
| POST | `/integracoes/atendimento/consentimentos` | Registra aceite |
| POST | `/atendimento/conversas/:id/assumir` | (usuário logado) Comercial assume; bot para naquela conversa |

**Rotas de assinatura**

| Método | Rota | Acesso |
| --- | --- | --- |
| POST | `/assinaturas/envelopes` | Usuário logado: gera documentos do negócio e envia o link |
| GET | `/a/:token` | Público: página de leitura e assinatura |
| POST | `/a/:token/codigo` | Público: envia o código ao WhatsApp (limite de tentativas) |
| POST | `/a/:token/assinar` | Público: valida código, grava eventos, gera evidência |
| GET | `/assinaturas/envelopes/:id/evidencia` | Usuário logado: baixa o PDF assinado |

Rotas públicas com o mesmo cuidado do link de captura: limite por IP, log e honeypot.

## Roadmap do CRM reordenado

O roadmap da documentação tem 12 semanas para o SaaS completo. Para a automação, a ordem muda: o que o bot precisa vem antes do que só o produto genérico precisa.

| Semanas | Foco |
| --- | --- |
| 1–2 | Fundação (como na documentação) + ajustes 1 a 5 + schema do módulo Atendimento + motor de regras com testes |
| 3–4 | Contatos e telefones, serviços, pipelines, negócios, campos personalizados (antecipados da semana 6) e rotas de integração. **Bot entra no ar no fim da semana 4** |
| 5 | Atividades, notas, anexos, Início e a tela de conversas com o botão “assumir” |
| 6 | Motor de automações com webhook e criar tarefa, configurado por seed (sem tela; antecipado das semanas 9–10) |
| 7–8 | Módulo Assinatura |
| 9 em diante | Lápis, importação, exportação, tela de auditoria, link de captura, tela de automações, polimento |

Com isso, o bot entra no ar 1 a 2 semanas depois do que previa o plano de automação, porque a fundação do CRM (auth, multi-tenant, RLS) vem antes.

## Decisões do product owner

| Pergunta | Resposta | Consequência |
| --- | --- | --- |
| O CRM será vendido? | Sim, o CRM e toda a operação | Módulos multi-tenant (seção Operação vendável). **23/12:** entregue sob medida, pagamento único, na infraestrutura de cada cliente |
| Plano da ColaresJur | Conta mestre, sem limites | Plano `interno` |
| Onde fica o Supabase | Auto-hospedado no Oracle | Backup, e-mail SMTP e monitoramento por nossa conta |
| Quem administra o servidor | O product owner, com apoio do Claude | Ver abaixo |
| Motor de condições filtra por pipeline e etapa? | Não se sabe | Especificado na seção de configuração |
| O CRM substitui o LinkLei? | Sim, vira o hub de operações advocatícias | Próximos módulos: Processos e prazos, Financeiro, Documentos |

**Sobre administrar o servidor juntos:** não tenho acesso ao servidor nem consigo vigiá-lo sozinho. O que faço: escrevo o docker-compose, os scripts de backup e restauração, o roteiro de atualização e um runbook de incidentes; você executa e me traz logs e erros quando algo falhar. O monitoramento automático com alerta cobre o tempo em que nenhum de nós está olhando.
