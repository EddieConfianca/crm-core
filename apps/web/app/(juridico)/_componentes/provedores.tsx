'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { ErroApi } from '../_lib/api'

export function Provedores({ children }: { children: React.ReactNode }) {
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // 4xx não melhora repetindo.
            retry: (n, e) => !(e instanceof ErroApi && e.status < 500) && n < 2,
          },
        },
      }),
  )
  return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
}
