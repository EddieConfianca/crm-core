# Primeiras tarefas no Claude Code

Cada bloco é uma sessão. Colar o prompt, revisar o plano, aprovar, revisar o diff, commitar.
Ordem pensada para o bot entrar no ar no fim da semana 4.

---

## T1 — Esqueleto do monorepo

> Leia o CLAUDE.md e docs/core/. Crie o monorepo pnpm com apps/web (Next.js 15, TypeScript,
> Tailwind, shadcn/ui), packages/db (Drizzle, drizzle.config.ts como em docs/core) e
> packages/regras (TypeScript puro + Vitest). Configure Supabase CLI local, os scripts do
> package.json raiz da documentação, ESLint, Prettier e um GitHub Actions que roda lint,
> testes de packages/regras e pnpm db:test. Ainda sem tabelas. Mostre o plano antes.

## T2 — Schema do core + ajustes

> Implemente em packages/db/schema todo o schema de docs/core (Schema Drizzle), com os ajustes
> de docs/alinhamento.md: plano 'interno' no planoEnum, responsavel_id em negocio e contato,
> tabela chave_api (schema/ajustes-core.ts). Gere a migration. Não crie policies ainda.

## T3 — Funções, policies e testes de RLS

> Crie as migrations SQL do Supabase com as funções, triggers e policies de docs/core
> (Policies RLS), o trigger de signup, e os testes de RLS e de papéis. Adicione um teste que
> falha se existir tabela em public sem RLS. Rode supabase db reset e pnpm db:test até passar.

## T4 — Motor de regras (pode rodar em paralelo com T2/T3)

> Em packages/regras, implemente funções puras, sem I/O:
> periodoDeGraca(dataUltimaDemissao, dataFatoGerador, { recebeuSeguroDesemprego, anosCarteira })
> e rendaPorPessoa(rendaFamiliar, pessoas, salarioMinimo), e desfechoMaternidade / desfechoBpc
> seguindo docs/roteiros.md. A perda da qualidade de segurado ocorre no 16º dia do 2º mês
> após o fim do prazo. Salário mínimo e limites vêm por parâmetro, nunca fixos no código.
> Escreva primeiro os testes: cada caso e cada caso-limite dos roteiros. Onde o roteiro tiver
> ponto em aberto, faça o teste com TODO e me liste as decisões pendentes no final.

## T5 — Módulos (schema)

> Adicione schema/modulos/atendimento.ts, assinatura.ts e plataforma.ts (arquivos em
> docs/modulos/) e a migration SQL de policies e triggers. Estenda os testes de RLS para as
> tabelas novas e teste que evento_assinatura e evidencia_final rejeitam UPDATE e DELETE.

## T6 — API base

> Implemente em apps/web/app/api/v1: auth/me, contatos (CRUD, telefones com a normalização
> da doc), serviços, pipelines, etapas (limite de 9), negócios (mover, ganhar, perder),
> atividades e notas. Formato de erro único. Paginação. Auditoria em toda alteração.
> Testes de integração contra o Supabase local.

## T7 — Rotas de integração do Atendimento

> Implemente o middleware de chave de API (prefixo + hash, escopos, ultimo_uso_em) e as rotas
> /api/v1/integracoes/atendimento/* de docs/alinhamento.md, usando buscar_contato_por_numero.
> conta_id sempre da chave. Teste: chave de uma conta nunca enxerga dado de outra.

## T8 — Seed da conta mestre

> Crie um seed de produção só para a conta mestre ColaresJur: plano interno, serviços,
> pipelines Comercial e Operação com as etapas, campos personalizados, usuário de sistema Bot,
> módulos atendimento e assinatura ativos. Idempotente (pode rodar duas vezes).
