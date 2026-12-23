# Tese de Produto — CRM Core

> **Revisão 23/12/2026:** o modelo de entrega foi refinado (infraestrutura do cliente, pagamento
> único, nenhum custo mensal obrigatório). Ver "Revisão 23/12" dentro de "Modelo de entrega".
>
> **Estado em 13/12/2026 — leia antes do resto.** Esta tese (30/11) descreve o CRM Core genérico.
> Desde então: o produto atual é o **CRM Jurídico** da ColaresJur (replanejamento de 04/12,
> `docs/planejamento/`), no ar em `crm.colaresjur.com.br` com a Deyzi (bot de triagem no
> WhatsApp) desde 09/12. O modelo de negócio também mudou: o CRM passa a ser a **porta de entrada
> de uma consultoria de automação** (seção "Modelo de entrega" no fim deste arquivo). O que segue
> abaixo continua valendo como visão do Core genérico, que será extraído na F5.


## **One-liner**

**O CRM Core é o CRM simples para pequenos negócios: organize contatos e funis, automatize o repetitivo e exporte seus dados quando quiser.**

## **Tese em uma frase**

**Para** pequenos negócios e profissionais liberais que hoje usam planilha, caderno ou WhatsApp bagunçado e acham CRMs tradicionais complexos, rígidos e que prendem dados,

**o CRM Core** é um CRM simples, limpo e personalizável o suficiente,

**que** organiza contatos, serviços, funis, tarefas e conversas sem exigir treinamento,

**diferente de** HubSpot/Salesforce, pesados demais, e de planilhas, que não têm processo,

**o CRM Core** oferece o mínimo poderoso: começa em minutos, adapta-se ao jeito do negócio e não sequestra seus dados.

## **Posicionamento**

**“O CRM que respeita seu tempo e seus dados.”**

Simples como planilha. Organizado como CRM. Livre como exportação.

---

## **Problema**

Pequenos negócios não abandonam CRM porque não querem organizar. Abandonam porque:

- CRM tradicional é complexo demais.
- Tem campos inúteis e pouca personalização.
- Exportar dados é difícil.
- Migrar de outro CRM exige implantação pesada.
- Exige treinamento e disciplina de enterprise.
- Automação, quando existe, é escondida ou complicada.
- Integrações com agenda, email e ERP são caras ou inexistentes.

Resultado: voltam para planilha, caderno ou conversa solta no WhatsApp.

---

## **Solução: CRM Core**

Um núcleo horizontal, simples e forte:

- Contatos e empresas.
- Catálogo de serviços.
- Pipeline kanban editável (até 9 etapas).
- Negócios = contato + serviço + etapa + valor.
- Tarefas, lembretes e próximas ações.
- Notas e anexos.
- Campos personalizados.
- Múltiplos telefones por contato.
- Importação e exportação CSV/JSON.
- Busca rápida.
- Permissões simples.
- Integração com WhatsApp no MVP 1.
- Personalização via lápis.
- Auditoria de tudo que for alterado.
- Automações simples e opcionais.
- Integração com Google Agenda (pós-MVP).
- Integração com ERP e provedores de email via API (pós-MVP).

---

## **Negócios — reformulação**

**Negócio não tem título. Negócio é contato + serviço + etapa + valor.**

O nome do contato é o título visual. O serviço é um chip colorido. Sem frase, sem bagunça.

### **Estrutura**

| **Campo** | **Descrição** |
| --- | --- |
| contato_id | quem está comprando |
| servico_id | o que está sendo vendido |
| pipeline_id | qual funil segue |
| etapa_id | em que ponto está |
| valor | quanto vale |
| data_fechamento_prevista | quando deve fechar |
| status | aberto, ganho, perdido |

### **Exemplos por contexto**

| **Contexto** | **Serviços** |
| --- | --- |
| Advogado | Previdenciário, Criminalista, Trabalhista, Consultoria |
| Veterinário | Consulta, Vacinação, Castração, Exame |
| Agência | Site, Campanha, Branding, Social Media |
| Consultor | Diagnóstico, Implantação, Treinamento |

### **Visual**

**No card do contato:**

text

```
João Silva
(11) 98765-4321
[Previdenciário] [Trabalhista]
```

**No kanban:**

text

```
┌─────────────────────┐
│  João Silva         │
│  [Previdenciário]   │
│  R$ 3.500           │
│  15/11              │
└─────────────────────┘
```

### **Regra de ouro**

**Negócio não tem título. Elimina frases longas, duplicidade e bagunça visual.**

### **Personalização**

Usuário pode renomear “Negócio” com lápis:

- Advogado → “Processo”
- Veterinário → “Atendimento”
- Agência → “Projeto”

E “Serviço” também:

- Advogado → “Área”
- Veterinário → “Procedimento”

---

## **Pipelines — regra de 9 etapas**

- Mínimo: 2 etapas (uma aberta + uma final).
- Máximo: **9 etapas** (hard cap).
- Tentar criar a 10ª: erro amigável “Você atingiu o limite de 9 etapas. Exclua ou mescle etapas para criar novas.”

**Por quê:** cabe no kanban sem scroll excessivo, força simplicidade, alinha com princípio radical.

**Validação:** front desabilita botão, back tem constraint.

---

## **WhatsApp no CRM Core — MVP 1**

Objetivo: **registrar o contato sem atrito**, não interpretar conversa.

**Decisão de posicionamento:** WhatsApp não é argumento de venda. É função que existe, funciona e o usuário descobre sozinho.

### **1. Cadastro manual dentro do CRM**

Fluxo padrão.

### **2. Cadastro rápido via link**

Um link curto, acessível pelo celular, que abre um formulário simples e cadastra direto no CRM.

O link é uma **ferramenta**, não uma entidade. É rota + formulário.

**Formato:** `https://crmcore.com/c/{slug-da-conta}`

O `{slug}` identifica a conta. Sem autenticação para quem preenche. Com proteções:

- Rate limit por IP (10/min).
- Rate limit por slug (100/h).
- Honeypot ou CAPTCHA invisível.
- Slug customizável.
- Opção de desativar.
- Log de todas as submissões.

**Campos:** Nome, WhatsApp, Empresa (opcional), Interesse (opcional), Observação (opcional).

Ao submeter:

- cria Contato com `origem = link`;
- opcionalmente cria Negócio no pipeline/etapa padrão;
- registra Atividade “cadastro via link”.

**Configuração:** `Configurações > Link de Captura` com slug, ativo, pipeline padrão, etapa padrão, mensagem de confirmação, campos visíveis.

### **3. Botão `wa.me`**

Abre conversa com mensagem pré-preenchida e registra atividade.

### **4. Registro rápido pós-conversa**

Tela mobile-first com botões: Respondeu, Agendou, Pediu preço, Sem interesse, Outro.

### **Decisões**

- Telefone é a chave principal de contato.
- Sem parser de conversa no MVP.
- Sem importação de `.txt` no MVP.
- Link de captura é ferramenta, não entidade.

---

## **Personalização**

**Princípio único: tudo que é personalizável se personaliza no lugar onde aparece, com um lápis.**

Regras de UX:

1. Lápis sempre no mesmo lugar relativo ao elemento.
2. Clique abre edição inline, não modal, não outra tela.
3. Enter salva, Esc cancela, clique fora salva.
4. Placeholder mostra o nome padrão quando o campo está vazio.
5. Botão “restaurar padrão” aparece só quando há customização ativa.
6. Sem confirmação para renomear.
7. Mobile: toque longo ou ícone visível.

**O usuário pode personalizar:** labels de entidades, labels de campos do sistema, nome de pipelines e etapas, nome de campos personalizados, nome de serviços.

**Não pode personalizar:** estrutura de entidades, lógica de permissões, lógica de exportação, chave de contato.

**O usuário é dono do vocabulário. Nós somos donos da estrutura.**

---

## **Auditoria**

Tudo que for criado, alterado ou removido gera registro.

- Log registra: quem, quando, o quê, valor anterior, valor novo.
- Inclui personalização de labels.
- Inclui importações, exportações e execuções de automação.
- Visível para o dono.
- Exportável.

---

## **Importação de dados**

Objetivo: **o cliente sai de outro CRM e começa a usar o nosso sem implantação.**

### **Fluxo: 3 passos**

1. **Subir o arquivo** — `.csv`, `.xlsx`, `.xls`. Detecção automática de encoding, delimitador e cabeçalho.
2. **Prévia com mapeamento automático** — 5 primeiras linhas, dropdown por coluna, opção “ignorar” e “criar campo personalizado”.
3. **Importar e reportar** — barra de progresso, relatório final, download de erros em CSV.

### **Encoding**

Detecta e corrige sozinho. Usuário nunca vê dropdown.

### **Telefone — normalização**

**Padrão completo:** DDD (2) + 9 + 8 dígitos = 11 dígitos

**Padrão mínimo:** 9 + 8 dígitos = 9 dígitos

Algoritmo: remove não-dígitos → remove prefixo 55 → extrai DDD e `telefone_normalizado` → fallback últimos 9 dígitos → marca inválido se falhar.

### **Regra de matching**

**Chave única:** `ddd + telefone_normalizado`.

- Ambos com DDD → match exato, mescla automática.
- Sem DDD → possível duplicado, vai para revisão.

### **Múltiplos telefones**

Um contato tem N telefones, um principal. Na importação, várias colunas viram vários `TelefoneContato`.

### **Cidade e estado**

Reconhecer colunas `cidade`, `city`, `municipio` → `Empresa.cidade`.

Reconhecer `estado`, `uf`, `state` → `Empresa.estado`. Normalizar UF para 2 letras maiúsculas.

### **Política de duplicados**

Dropdown: Atualizar existentes (padrão), Ignorar duplicados, Criar tudo como novo.

### **Onde fica**

`Configurações > Dados > Importar`. Só dono e admin. Evento raro.

**Exportação** no mesmo lugar.

---

## **Integrações (pós-MVP)**

### **Google Agenda**

**Arquitetura:** Google Calendar API. Cada usuário conecta sua própria agenda via OAuth 2.0.

**Fluxo:**

1. Usuário clica em “Conectar Google Agenda” em `Configurações > Integrações`.
2. Autoriza leitura e escrita.
3. Backend armazena **refresh token** criptografado, vinculado ao `Usuario`.
4. Ao criar `Atividade` tipo `reuniao` com data, backend cria evento no Google Calendar.
5. Push notifications do Google avisam o CRM sobre mudanças (fase 2).

**Custo:** R$ 0,00. API gratuita. Limites: 10.000 req/min por projeto, 600 req/min por usuário.

**Roadmap:**

- **Fase 1:** unidirecional (CRM → Google Agenda).
- **Fase 2:** bidirecional com push notifications.
- **Fase 3:** Outlook (Microsoft Graph).

### **ERP e Provedores de Email**

Integração via APIs e endpoints REST. Cada provedor vira um adapter. Fora do MVP.

- **ERP:** TOTVS, Omie, Bling, Conta Azul.
- **Email:** Gmail, Outlook, Resend, SendGrid.

---

## **Mercado**

Brasil tem milhões de pequenos negócios usando planilha, caderno ou WhatsApp solto.

Eles não querem CRM. Querem organizar clientes.

**Nosso alvo:** MEI, microempresa e profissional liberal que já tentou CRM e desistiu.

**Nosso espaço:** entre a planilha (grátis e caótica) e o RD/HubSpot (poderoso e pesado).

---

## **Modelo de receita**

| **Plano** | **Preço** | **Limites** |
| --- | --- | --- |
| Free | R$ 0 | 100 contatos, 1 usuário, WhatsApp, exportação total, 3 automações, Google Agenda |
| Pro | R$ 49/mês | Contatos ilimitados, 3 usuários, campos personalizados, importação avançada, automações ilimitadas, integrações |
| Business | R$ 99/mês | Usuários ilimitados, auditoria, suporte prioritário, ERP |

**Princípios:**

- Sem cobrança por usuário no Pro.
- Exportação total mesmo no Free.
- WhatsApp incluso no Free.
- Sem taxa de setup.
- Cancelamento em 1 clique.

---

## **Go-to-Market**

### **Fase 1 — Validação (0–3 meses)**

Meta: **20 clientes ativos**. Canal: rede pessoal, indicação. NPS > 40, churn < 10%.

### **Fase 2 — Tração (3–9 meses)**

Meta: **200 clientes pagantes**. Freemium, SEO, YouTube curto, parceria com contadores. CAC < R150,LTV>R150,*LTV*>*R* 900.

### **Fase 3 — Consolidação (9–18 meses)**

Meta: **500–1.000 clientes pagantes**. Templates verticais, programa de indicação, Sebrae. Churn < 5%, NPS > 50.

**Se chegarmos a 1.000 pagantes, é sucesso gigantesco.**

---

## **Análise SWOT**

**Forças**

- Simplicidade radical.
- Personalização com lápis.
- Exportação total.
- Importação sem implantação.
- Automação simples e opcional.
- Google Agenda gratuito.
- Mobile-first.
- Auditoria desde o MVP.

**Fraquezas**

- Marca inexistente.
- Sem track record.
- Sem app nativo.
- Sem automações avançadas.
- Equipe pequena.

**Oportunidades**

- SMB brasileiro mal atendido.
- Desilusão com RD/HubSpot.
- Migração de CRM é dor.
- Parcerias com contadores.
- Integração com agenda como diferencial.
- Conteúdo educativo.

**Ameaças**

- RD simplificar.
- HubSpot Free.
- Meta mudar regras do WhatsApp.
- Churn natural do SMB.
- Crise econômica.

---

## **Stack técnica**

### **Gratuita, multi-tenant com login desde o início**

| **Camada** | **Escolha** |
| --- | --- |
| Frontend + API | Next.js 15 + TypeScript |
| UI | shadcn/ui + Tailwind + Framer Motion |
| Kanban | dnd-kit |
| Estado | TanStack Query + Zustand |
| Formulários | React Hook Form + Zod |
| Banco | Supabase Postgres com RLS |
| Auth | Supabase Auth (email + senha) |
| Storage | Supabase Storage |
| ORM | Drizzle + Supabase CLI |
| Jobs | [Trigger.dev](https://trigger.dev/) free |
| Deploy | Vercel Hobby |
| Erros | Sentry free |
| Logs | Axiom free |
| Repo | GitHub + Actions |

Custo: R$ 0/mês.

### **Multi-tenancy**

- Shared schema com `conta_id` em todas as tabelas.
- RLS em todas as tabelas.
- Função `auth_conta_id()` para policies limpas.
- Papéis: dono, admin, membro.
- Link de captura via Edge Function com `service_role`.

### **Automações**

- Motor de regras em TypeScript puro.
- [Trigger.dev](https://trigger.dev/) para fila e retry.
- Tabelas `Automacao` e `ExecucaoAutomacao`.
- Sem builder visual. Formulário em 3 passos.
- Log auditável.

### **Google Agenda**

- Google Calendar API.
- OAuth 2.0 por usuário.
- Refresh token criptografado.
- Push notifications (fase 2).
- Custo: R$ 0.

---

## **Princípios de produto**

1. Simplicidade radical: onboarding em menos de 10 minutos.
2. Dados são do cliente: exportação total desde o MVP.
3. WhatsApp é função, não argumento.
4. Customização suficiente: sem virar no-code.
5. Mobile-first.
6. Sem prisão de dados.
7. Core agora, verticais depois.
8. Personalização com lápis.
9. Auditoria sempre.
10. Ferramenta não é entidade.
11. Técnico é problema nosso.
12. Migração sem implantação.
13. Meta realista: 500–1.000 pagantes é sucesso.
14. Automação é opcional.
15. Sem builder visual.
16. Negócio não tem título: contato + serviço + etapa + valor.
17. Integrações via API, gratuitas quando possível.

---

## **MVP do CRM Core**

- Cadastro de contatos e empresas (com cidade e estado).
- Múltiplos telefones por contato.
- Catálogo de serviços.
- Pipeline kanban editável (até 9 etapas).
- Negócios = contato + serviço + etapa + valor.
- Tarefas e lembretes (com criado_em, criado_por, concluida_em).
- Notas e anexos.
- Campos personalizados simples.
- Importação/exportação CSV/JSON.
- Busca rápida.
- Personalização via lápis.
- Auditoria de alterações.
- Automações nível 2: 6 gatilhos, 5 ações.
- WhatsApp MVP 1: cadastro manual, link de captura, `wa.me`, registro rápido.

## **Fora do MVP**

- Google Agenda (pós-MVP, fase 1).
- ERP e provedores de email.
- Parser de conversa e importação de `.txt`.
- Bot de WhatsApp e API oficial.
- Inbox unificado.
- Automações com delay, ramificação, WhatsApp e email.
- Builder visual.
- E-mail marketing.
- Relatórios complexos.
- Verticais.
- ERP, financeiro, telefonia.
- Múltiplos links de captura com rastreamento.
- Importação de negócios/pipelines.
- Deduplicação fuzzy.

---

## **Métricas de sucesso**

- Tempo até primeiro valor.
- % de contatos via link rápido.
- % que usa campos personalizados.
- % que personaliza labels.
- % que cria ao menos 1 automação.
- % que conecta Google Agenda.
- Importações concluídas.
- Exportações realizadas.
- Retenção semanal.
- NPS.
- Churn.
- Conversão Free → Pro.

---

## **Riscos e decisões**

- **WhatsApp:** MVP 1 com link e registro manual reduz risco.
- **LGPD:** dados de contatos exigem cuidado.
- **Duplicidade:** telefone como chave; sem DDD gera ambiguidade.
- **Link de captura:** rate limit, honeypot, log.
- **Customização:** se exagerar, vira complexo.
- **Auditoria:** definir retenção.
- **Importação:** processamento assíncrono.
- **Automação:** idempotência, teto por conta, log.
- **Google Agenda:** OAuth exige cuidado com refresh token; criptografar.
- **CAC alto:** SEO, conteúdo e indicação antes de mídia paga.
- **Churn natural do SMB:** onboarding simples, valor em 10 minutos.
- **Suporte:** ajuda simples e humana.

---

## **Não objetivos**

- Não ser ERP.
- Não ser ferramenta completa de marketing.
- Não competir com Salesforce/HubSpot no enterprise.
- Não ter customização infinita.
- Não prender dados.
- Não criar verticais agora.
- Não interpretar conversas no MVP.
- Não criar entidade para ferramenta.
- Não expor decisões técnicas ao usuário.
- Não perseguir escala de venture.
- Não usar WhatsApp como argumento de venda.
- Não construir builder visual de automação.
- Não obrigar automação.
- Não dar título a negócio.

## **Modelo de entrega (13/12/2026)**

Decisões do dono entre 10/12 e 13/12. Detalhe, números e fontes no doc "Consultoria de automação:
tese, custos de WhatsApp e agentes de IA" e no `docs/log-desenvolvimento.md`.

### **Consultoria, não SaaS de assinatura**

- A consultoria (PO + sócio dev) mapeia processos e regras de negócio e entrega um sistema
  interno sob medida, montado a partir de kits reutilizáveis (núcleo + jurídico + médico).
- Cliente-alvo: escritórios jurídicos (qualquer área) e clínicas, de 5 a 20 pessoas, com
  faturamento alto por funcionário. Primeiro case: ColaresJur.
- Preço: implantação única de R$ 10–15 mil, com hospedagem e domínio inclusos; depois, pacotes de
  horas (5 h ou 10 h) ou hora avulsa. Sem mensalidade por usuário. Descoberta gratuita.
- **Independência e transparência:** o sistema, os dados, o domínio e o número de WhatsApp são do
  cliente; tudo documentado (log, regras, modelo de dados, instruções para IA) para qualquer dev
  assumir. O ideal é o cliente sair da consultoria logo após a implantação e o sistema seguir
  operando sozinho.

### **Uma instância por cliente**

- Cada cliente tem a própria instância em nuvem (não é multi-tenant entre clientes da
  consultoria). O schema continua com `conta_id` e RLS, o que mantém a segurança e permite o Core
  genérico depois.
- A consultoria monitora a frota de fora (se cada instância está no ar e saudável), sem ficar no
  caminho dos dados. Se o cliente sair, o monitoramento para e nada quebra.

### **WhatsApp: dois produtos, escolhidos na implantação**

- **Oficial (API da Meta):** a consultoria é **Tech Provider** da Meta. O cliente conecta pelo
  Embedded Signup, fica dono da conta (WABA) e do número e paga a Meta direto no cartão dele. O
  token do cliente fica cifrado na instância dele e o webhook aponta direto para ela (endereço
  alternativo por WABA). O "Conector" da consultoria só é usado na implantação (troca do código
  pelo token, que exige o segredo do app); nunca fica no caminho das mensagens. Dependência que
  sobra: o app da consultoria precisa continuar ativo (compromisso em contrato; plano B de
  migração documentado).
- **Não oficial (Evolution API):** mais barato, roda dentro da instância do cliente; exige termo
  de ciência do risco de banimento e número dedicado.
- O motor fica fixo na configuração do servidor; a tela mostra só o status. Trocar de motor é
  serviço do pacote de horas. Nomes comerciais dos dois produtos a definir.

### **Guardrails de uso (código, não só instrução do bot)**

Receptivo por padrão; envio ativo só com modelo aprovado e consentimento registrado; limite por
dia e por minuto por instância; nenhuma tela de disparo em massa; modelos de marketing
desligados de fábrica; pausa automática de envios se a Meta rebaixar a qualidade do número; todo
envio ativo em `registro_auditoria`. As mesmas regras, mais rígidas, valem para a Evolution.
Regras de uso também no contrato.

### **Revisão 23/12: infraestrutura do cliente e nenhum custo mensal obrigatório**

Decisões do dono em 23/12. Onde conflitar com as seções acima (13/12), vale esta.

- **Pagamento único, pode parcelar.** O cliente paga a implantação e fica com os próprios
  sistemas, CRM incluído. Não há mensalidade da consultoria. O preço cobre o trabalho e a
  implantação, sem embutir anos de infraestrutura.
- **Infraestrutura do cliente por padrão.** A instância roda no PC ou servidor do escritório
  (pacote `infra/local/`, como na ColaresJur). Se o cliente não tiver máquina, a implantação
  inclui a compra de um mini PC, pago uma vez. Nuvem só se o cliente quiser, contratada e paga
  por ele direto ao fornecedor. Substitui o "hospedagem inclusa" e a "instância em nuvem" de
  13/12.
- **Nenhum custo mensal obrigatório.** Toda peça usa plano grátis em nome do cliente:
  Cloudflare Tunnel, Resend (e-mail), Groq e Cloudflare Workers AI (IA), Google (Agenda),
  Evolution (WhatsApp não oficial). Custo recorrente que sobra: domínio (anual, pago pelo
  cliente), internet e energia, que o escritório já tem. Serviço pago é opcional e o cliente
  paga direto: WhatsApp oficial (Meta, por conversa), IA paga, nuvem. Virou a regra 12 do
  `CLAUDE.md`.
- **Contas em nome do cliente desde o primeiro dia.** A consultoria cria as contas durante a
  implantação, já no e-mail do escritório, e o cliente liga a verificação em duas etapas no
  celular dele. Não há chave para "transferir" depois. Tudo listado no caderno de entrega
  (`docs/entrega/caderno-de-entrega.md`).
- **Garantia e horas.** Depois da entrega, um período de garantia com correções incluídas (90
  dias, a confirmar no contrato). Depois, suporte e atualização só sob demanda (pacote de horas
  ou hora avulsa). O contrato diz que, sem manutenção contratada, as atualizações de segurança
  depois da garantia são responsabilidade do cliente.
- **Monitoramento opcional.** O monitor de disponibilidade roda numa conta do cliente (ex.:
  GitHub dele) ou não roda; a consultoria não fica no caminho dos dados.
- **IA da instância.** As chaves de IA são do cliente e ficam no `.env` da instância. Sem chave,
  o sistema funciona sem os recursos de IA. Em máquina com placa de vídeo (o PC da ColaresJur tem
  RTX 3060), dá para rodar um modelo local, grátis e sem os dados saírem do escritório.

### **Agente com trilhos**

O bot usa LLM (Groq) só para entender e extrair dados; o motor de regras (`packages/regras`)
decide o desfecho e os textos críticos são aprovados. Evolução planejada: o mesmo LLM também
classifica intenção, responde dúvidas a partir de uma base de conhecimento aprovada e retoma o
roteiro. Posicionamento: "agente de IA que conversa como gente e decide pelas regras do seu
negócio", com custo de centavos por atendimento.

