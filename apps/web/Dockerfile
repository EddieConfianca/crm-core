# syntax=docker/dockerfile:1
# Imagem do app (Next.js standalone) e das ferramentas do monorepo (seed).
# Contexto de build = raiz do repositório (infra/local/docker-compose.yml já aponta para ela).
#
#   docker build -f apps/web/Dockerfile -t crm-app .                         # app
#   docker build -f apps/web/Dockerfile --target ferramentas -t crm-tools .  # pnpm + deps

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

# Dependências de todo o workspace, a partir do lockfile.
FROM base AS fonte
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile

# Ferramentas: roda scripts do monorepo (ex.: pnpm db:seed:colaresjur) contra o banco do compose.
FROM fonte AS ferramentas
CMD ["pnpm", "--version"]

FROM fonte AS builder
RUN pnpm --filter web build

# Imagem final: só a saída standalone, sem o código-fonte nem devDependencies.
FROM node:22-alpine AS app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=builder --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
# public/ tem o modelo do e-mail de recuperação de senha, que o Auth busca em
# http://app:3000/emails/recuperar-senha.html.
COPY --from=builder --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
