import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Build autocontido para a imagem Docker (apps/web/Dockerfile, infra/local).
  output: 'standalone',
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  transpilePackages: ['@crmcore/regras', '@crmcore/juridico'],
  // Lint roda na raiz do monorepo (pnpm lint) e no CI.
  eslint: { ignoreDuringBuilds: true },
}

export default nextConfig
