# Demo da triagem

SPA estática que simula a conversa do bot de triagem nos dois fluxos de
[`docs/roteiros.md`](../../docs/roteiros.md): salário-maternidade e BPC/LOAS para criança autista.
Feita para o advogado responsável revisar perguntas, textos e desfechos antes de o bot ir ao ar.

- **A próxima pergunta e o desfecho vêm sempre do motor real** (`@crmcore/regras`:
  `desfechoMaternidade` e `desfechoBpc`). A UI só mostra o controle do campo que o motor pediu.
- **Nada é salvo nem enviado.** Sem backend, sem chamadas externas, sem IA, sem `localStorage`.
  A faixa do topo avisa para não digitar dados reais.
- B0 (escolha do assunto) é por palavra-chave simples na primeira mensagem
  (`src/palavras-chave.ts`); na versão real, quem lê a mensagem é o bot.

## Onde mexer

| Arquivo            | O quê                                                                        |
| ------------------ | ---------------------------------------------------------------------------- |
| `src/mensagens.ts` | **Todos os textos do bot.** Texto provisório, aguarda aprovação do advogado. |
| `src/config.ts`    | Salário mínimo (2026: R$ 1.621) e data de hoje, passados ao motor.           |
| `src/estado.ts`    | Reducer da conversa (responder, voltar, recomeçar) e leitura pelo motor.     |
| `src/passos.ts`    | Código do passo do roteiro (M1, M5a, B2a...) para cada campo pedido.         |
| `tests/`           | Vitest: caminhos completos dos dois fluxos pelo estado.                      |

## Comandos

```bash
pnpm install
pnpm --filter @crmcore/demo-triagem dev        # http://localhost:5173
pnpm --filter @crmcore/demo-triagem test
pnpm --filter @crmcore/demo-triagem build      # gera apps/demo-triagem/dist
```

## Deploy na Vercel (exceção só para esta demo)

O produto **não** usa Vercel (`CLAUDE.md` e `docs/alinhamento.md`, seção Hospedagem: o plano
Hobby não permite uso comercial). Esta demo é a única exceção aprovada: estática, interna, sem
dados e sem backend. Para uso que não seja só revisão interna, usar plano pago ou o Oracle (abaixo).

Projeto novo na Vercel, importando este repositório:

- **Root Directory:** `apps/demo-triagem` (deixar ligado "Include files outside the root directory",
  o padrão, porque o app usa `packages/regras` do monorepo)
- **Framework Preset:** Vite
- **Install Command:** `cd ../.. && pnpm install --frozen-lockfile --filter @crmcore/demo-triagem...`
- **Build Command:** `pnpm build` (roda `tsc` e `vite build`)
- **Output Directory:** `dist`
- **Node.js:** 22 (igual ao `.nvmrc`)

Esses valores já estão em [`vercel.json`](./vercel.json); a Vercel usa a versão do pnpm do campo
`packageManager` do `package.json` da raiz. Recomendado: ligar **Deployment Protection**
(Vercel Authentication ou senha) para o link não ficar aberto. O `vercel.json` já manda
`X-Robots-Tag: noindex` e uma CSP sem conexões externas.

## Servir no Oracle depois

O build é só HTML, CSS e JS com caminhos relativos; qualquer servidor estático serve.
No servidor Oracle, atrás do proxy reverso que já atende o app:

```bash
pnpm --filter @crmcore/demo-triagem build
```

```bash
docker run -d --name demo-triagem --restart unless-stopped -p 127.0.0.1:8081:80 -v "$PWD/apps/demo-triagem/dist:/usr/share/nginx/html:ro" nginx:alpine
```

Depois apontar um subdomínio (ex.: `demo.<domínio>`) para `127.0.0.1:8081` no proxy, com
autenticação básica, e repetir os cabeçalhos do `vercel.json` no proxy.
