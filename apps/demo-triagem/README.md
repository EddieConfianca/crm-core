# Demo da triagem

SPA estática que simula, como conversa de celular, o bot de triagem nos dois fluxos de
[`docs/roteiros.md`](../../docs/roteiros.md): salário-maternidade e BPC/LOAS para criança autista.
Feita para o advogado responsável revisar perguntas, textos e desfechos antes de o bot ir ao ar.

- **Só texto, como no WhatsApp.** Sem botões de resposta: escolhas vêm numeradas na própria
  mensagem e o bot aceita o número ou a palavra; datas e valores são digitados livres
  (`15/3/25`, `março de 2025`, `R$ 1.200,00`, `1.200`). Se não entender, o bot pede de novo
  com um exemplo. "Não sei" vale onde o motor aceita.
- **A próxima pergunta e o desfecho vêm sempre do motor real** (`@crmcore/regras`:
  `desfechoMaternidade` e `desfechoBpc`). A demo só decide como perguntar e como ler o texto.
  B1 (quem mora com a criança) e B2a (renda por partes) são sequências de perguntas simples
  que montam um único campo do motor.
- **Nada é salvo nem enviado.** Sem backend, sem chamadas externas, sem IA, sem `localStorage`.
  A faixa do topo avisa para não digitar dados reais.
- O que o CRM receberia fica atrás do botão **Ver o que o escritório recebe**.

## Onde mexer

O motor de diálogo e os textos do bot ficam em [`packages/juridico`](../../packages/juridico)
(`@crmcore/juridico`), o mesmo pacote que o bot do WhatsApp usa (`apps/web/lib/bot`). A demo
só desenha a conversa.

| Arquivo                                        | O quê                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| `packages/juridico/src/triagem/mensagens.ts`   | **Todos os textos do bot** (demo e WhatsApp). Aguardam aprovação do dono. |
| `packages/juridico/src/triagem/dialogo.ts`     | Motor de diálogo: passa cada mensagem pelos interpretadores e pelo motor. |
| `packages/juridico/src/triagem/interpretar.ts` | Leitura de sim/não, opção numerada, data, valor e número digitados.       |
| `packages/juridico/src/triagem/passos.ts`      | Código do passo do roteiro (M1, M5a, B2a...) para cada campo pedido.      |
| `packages/juridico/tests/`                     | Vitest: conversas completas digitando texto e os interpretadores.         |
| `src/mensagens.ts`                             | Textos da tela da demo (faixa, botões, painel) e o fim da simulação.      |
| `src/config.ts`                                | Nome do escritório, salário mínimo (2026: R$ 1.621) e data de hoje.       |
| `tests/`                                       | Vitest: voltar, recomeçar e o fim da simulação.                           |

## Comandos

```bash
pnpm install
pnpm --filter @crmcore/demo-triagem dev        # http://localhost:5173
pnpm --filter @crmcore/demo-triagem test
pnpm --filter @crmcore/juridico test          # motor de diálogo e textos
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
