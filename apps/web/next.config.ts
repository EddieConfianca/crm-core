import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Build autocontido para a imagem Docker do servidor Oracle.
  output: 'standalone',
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  transpilePackages: ['@crmcore/regras'],
  // Lint roda na raiz do monorepo (pnpm lint) e no CI.
  eslint: { ignoreDuringBuilds: true },
}

export default nextConfig
