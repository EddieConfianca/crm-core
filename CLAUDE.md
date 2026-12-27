# CRM Core — instruções para o Claude Code

CRM multi-tenant entregue **sob medida por uma consultoria de automação**: o cliente paga uma vez
(pode parcelar), fica dono do sistema e roda tudo na **infraestrutura dele**, sem mensalidade
obrigatória (ver "Modelo de entrega" em `docs/core/tese-de-produto.md`). Não é SaaS de assinatura.
O `conta_id` e a RLS continuam em tudo (segurança e reuso dos kits). O primeiro cliente
(conta mestre, plano `interno`) é o escritório ColaresJur, que usa também os módulos de
Atendimento (bot de triagem no WhatsApp) e Assinatura. O objetivo de longo prazo é virar o hub de
operações advocatícias.

## Produto atual (replanejamento de 04/12)

- **Produto atual = CRM Jurídico** (vertical previdenciário da ColaresJur). O Core genérico vem depois.
- **Código só do jurídico** fica em `packages/juridico` e `apps/web/app/(juridico)`.
- **O Core genérico será extraído na F5** (repositório próprio só então).
- **Prioridade atual = F0 (infra) e F1 (chatbot + CRM).** Fases, épicos e marcos em
  `docs/planejamento/2026-12-04-juridico-primeiro.md` e no `docs/log-desenvolvimento.md`.

## Documentação (ler antes de mudar algo na área)

- `docs/core/` — tese de produto, feature list, schema Drizzle, policies RLS, migrations e seed, endpoints da API.
- `docs/alinhamento.md` — ajustes do core e módulos para a automação (fonte de verdade quando conflitar com `docs/core/`).
- `docs/roteiros.md` — roteiros de triagem do escritório e pontos ainda abertos.
- `docs/log-desenvolvimento.md` — log único do projeto: épicos, marcos, registro cronológico dos PRs e índice de decisões.
- `docs/frontend.md` — como o app web é montado, regras, Kit de Marca e prévia local para conferir telas.
- `docs/identidade-visual.md` — manual do visual (cores, tipos, componentes, movimento, voz). Toda tela segue o canvas e passa por comparação lado a lado antes do merge.
- `infra/local/MIGRAR.md` — levar a operação para outro PC (`exportar.ps1` / `importar.ps1`).
- `docs/entrega/caderno-de-entrega.md` — modelo do caderno que o cliente recebe na entrega (contas, chaves, backup, garantia).
- `docs/planejamento/` — planos de fase; o vigente é `2026-12-04-juridico-primeiro.md` (fases F0 a F5).

## Stack

Next.js 15 + TypeScript, shadcn/ui + Tailwind, TanStack Query + Zustand, React Hook Form + Zod,
Supabase (auto-hospedado) com Postgres + RLS, Drizzle + Supabase CLI, Vitest.
Hospedagem (decisões de 07/12 e 23/12): **na infraestrutura do cliente**. Na ColaresJur, PC
Windows 11 do escritório com Docker Desktop (WSL2), publicado pelo Cloudflare Tunnel em
`crm.colaresjur.com.br`; pacote em `infra/local/`. Nuvem (ex.: Hostinger) só se o cliente quiser,
contratada e paga por ele. Oracle cancelada. NÃO usar Vercel. pnpm workspaces.

Exceção única à regra da Vercel: `apps/demo-triagem`, demo estática para revisão interna, sem
backend e sem dados (ver o README do app). A regra continua valendo para o produto e para
qualquer outro app.

## Estrutura

```
apps/web/                 Next.js (UI + API em /api/v1)
apps/demo-triagem/        demo estática da triagem (Vite + React), usa packages/regras
apps/web/scripts/previa/  prévia local do frontend com dados de exemplo (docs/frontend.md)
infra/local/              servidor local: docker-compose, setup.ps1, backup.ps1, README
packages/db/              schema Drizzle, migrations, seed, testes de RLS
  schema/                 core
  schema/modulos/         atendimento.ts, assinatura.ts, plataforma.ts
packages/regras/          motor de regras de triagem (TypeScript puro, sem I/O)
packages/juridico/        código só do jurídico: motor de diálogo e textos do bot (sem I/O)
apps/web/app/(juridico)/  telas e rotas só do jurídico (a criar)
supabase/migrations/      funções, policies, triggers (SQL)
docs/
```

## Regras que não se quebram

1. **Multi-tenant sempre.** Toda tabela nova tem `conta_id`, RLS habilitada e policies. Rodar `pnpm db:test` antes de concluir qualquer tarefa que toque o banco.
2. **Schema no Drizzle, lógica no SQL do Supabase CLI.** Nunca editar migration já aplicada.
3. **Core não conhece o bot.** Código de Atendimento e Assinatura fica em `schema/modulos/` e em rotas próprias; o core só é chamado pela API.
4. **Rotas de integração rodam com service_role:** filtrar `conta_id` explicitamente, sempre a partir da chave de API. Nunca confiar em `conta_id` vindo do corpo da requisição.
5. **Regras jurídicas são código puro em `packages/regras`,** com teste para cada caso dos roteiros. A IA do bot nunca decide desfecho; só extrai dados.
6. **Dados sensíveis** (CPF, saúde) só cifrados (pgcrypto), na tabela `dado_sensivel`. Nunca em log, nunca em campo personalizado, nunca em seed com dado real.
7. **Tabelas de evidência são somente inserção** (`evento_assinatura`, `evidencia_final`, `documento_assinavel`). Não criar rotas de UPDATE/DELETE para elas.
8. **Auditoria:** toda alteração de dado gera `registro_auditoria`. Ações do bot usam o usuário de sistema "Bot".
9. **Erros da API** no formato único da doc (`{ error: { code, message, details } }`).
10. Nomes: tabelas no singular em snake_case; TypeScript em camelCase; textos de UI em português.
11. **Log de desenvolvimento em todo PR.** Todo PR atualiza `docs/log-desenvolvimento.md` no mesmo PR: entrada no registro cronológico (data, PR, épico, o que mudou, decisões, pendências), status do épico, tabela de marcos e índice de decisões quando houver decisão nova. O CI (job `log`) falha se o PR alterar código (qualquer arquivo fora de `docs/` que não seja `.md`) sem tocar no log.
12. **Nenhum custo mensal obrigatório para o cliente.** Toda dependência nova precisa de plano
    grátis **em nome do cliente** e de um jeito de trocar de fornecedor só por configuração (sem
    mudar código). Se o plano grátis acabar ou o limite do dia estourar, o sistema perde só
    aquele recurso e o resto segue funcionando (ex.: assistente sem IA continua com os comandos
    fixos). Chaves e contas ficam no `.env` da instância do cliente, nunca em conta da
    consultoria. Serviço pago (WhatsApp oficial, IA paga, nuvem) é opcional, escolhido e pago
    pelo cliente direto ao fornecedor.
13. **Setup fácil para o consultor e para o escritório.** Toda funcionalidade nova vem com o jeito
    de configurar sem programador: o que não é segredo (OAB acompanhada, horários, textos, cores,
    funis) se configura **na tela de Configurações**; segredo (chave de API, token) entra pelo
    `setup.ps1` com pergunta guiada ou por um passo do `infra/local/README.md` em PowerShell, e
    ganha linha no caderno de entrega (`docs/entrega/caderno-de-entrega.md`). Sem a configuração,
    a tela diz o que falta e onde configurar, em vez de quebrar.

## Comandos

```
pnpm install
supabase start            # Supabase local
pnpm db:generate          # gera migration do schema
supabase db reset         # recria banco local (schema + funções + policies + seed)
pnpm db:seed
COLARESJUR_DONO_EMAIL=... pnpm db:seed:colaresjur [--gerar-chave]   # conta mestre (idempotente)
pnpm db:test              # testes de RLS e papéis
pnpm --filter @crmcore/regras test
pnpm --filter @crmcore/juridico test
pnpm --filter web dev
pnpm --filter @crmcore/demo-triagem dev
powershell -ExecutionPolicy Bypass -File infra\local\setup.ps1     # servidor local (Windows)
powershell -ExecutionPolicy Bypass -File infra\local\exportar.ps1  # migração: pacote no PC antigo
powershell -ExecutionPolicy Bypass -File infra\local\importar.ps1 -Pacote <pasta>   # migração: PC novo
```

## Como trabalhar

- Uma tarefa por sessão. Começar em modo de planejamento, mostrar o plano, esperar aprovação.
- Escrever os testes antes do código em `packages/regras` e nas policies.
- Mudanças pequenas, um commit por passo, mensagem em português.
- Se a documentação estiver ambígua ou em conflito, perguntar em vez de adivinhar.
- **Comandos para o dono sempre em PowerShell** (Windows 11), inclusive para criar ou editar
  arquivos (ex.: `notepad .env`, `Set-Content`), nunca bash. Passo a passo para leigo: um comando
  por bloco, dizendo onde clicar (ex.: menu Iniciar > digitar "PowerShell" > Enter), em que pasta
  estar e o que deve aparecer na tela depois de cada passo.
