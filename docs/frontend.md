# Frontend do CRM Jurídico

Como o app web (`apps/web`) está montado, onde fica cada coisa e como mudar uma tela sem fugir do visual combinado. A identidade visual (cores, tipos, componentes, movimento) tem manual próprio: [`identidade-visual.md`](identidade-visual.md).

Última revisão: 18/12/2026 (PRs #48 a #51).

## Stack

| Parte | Escolha |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript estrito |
| Estilo | Tailwind CSS 4 (tokens em `app/globals.css`, `@theme inline`), shadcn/ui (new-york-v4) em `components/ui` |
| Dados | TanStack Query (consultas em `_lib/consultas.ts`), API própria em `/api/v1` (`_lib/api.ts`) |
| Formulários | React Hook Form + Zod |
| Fontes | Inter (`@fontsource-variable/inter`) no texto; Outfit (arquivo em `app/fontes`, `next/font/local`) em títulos e números grandes |
| Avisos | `sonner` (toasts) |
| Testes | Vitest (`apps/web/tests`, com banco), prévia local para conferir telas (abaixo) |

## Onde fica cada coisa

```
apps/web/
  app/
    globals.css               tokens do tema, utilitários (glass, vidro-marca, hachura), animações
    layout.tsx                fontes (Inter + Outfit) e provedores globais
    fontes/                   Outfit-variavel.ttf + licença OFL
    (juridico)/
      (app)/layout.tsx        Moldura: menu no topo + conteúdo (só telas logadas)
      (app)/inicio/           Início (cards com GET /inicio/resumo)
      (app)/conversas/        caixa de conversas do bot (WhatsApp, Instagram, Facebook)
      (app)/atendimentos/     Jornada (kanban por funil) e ficha do atendimento
      (app)/clientes/         lista e ficha do cliente (3 colunas)
      (app)/tarefas/          tarefas com abas
      (app)/agenda/           mês/semana, dia escolhido e horários da Deyzi
      (app)/configuracoes/    seções (Kit de Marca, funis, membros, agenda, textos, lembretes…)
      _componentes/           peças compartilhadas das telas
      _lib/                   api, consultas, tipos, formato (datas, moeda), rótulos
    api/v1/                   rotas da API (o código fica em lib/api/recursos)
  components/ui/              shadcn/ui adaptado (button, card, input, dropdown…)
  lib/tema.ts                 Kit de Marca: tons e contraste a partir da cor da conta
  scripts/previa/             prévia local com dados de exemplo (servidor.mjs, foto.py)
```

### Peças compartilhadas (`app/(juridico)/_componentes`)

| Arquivo | O que é |
| --- | --- |
| `moldura.tsx` | Moldura das telas logadas: `TemaDaConta`, `MenuSuperior`, conteúdo até 1392 px |
| `menu-superior.tsx` | Menu no topo: logo, pílula de páginas com mola, busca, avisos, configurações, conta |
| `tema-da-conta.tsx` | Aplica a cor do Kit de Marca (variáveis CSS) em todas as telas |
| `ui.tsx` | `Cabecalho`, `Painel`, `linha`, `Selo`, `SeloBeneficio`, `Avatar`, `LinkTexto`, `Carregando`, `Vazio` |
| `campos.tsx` | `Campo`, `Texto`, `Selecao`, `AreaTexto` (formulários) |
| `abas-vidro.tsx` | Abas em pílula com a pílula grafite deslizando (nome histórico) |
| `linha-tarefa.tsx` | Linha de tarefa com marcar/desmarcar |
| `historico.tsx` | Linha do tempo (notas e tarefas) da ficha |
| `triagem.tsx` | Campos e selo do desfecho da triagem da Deyzi |
| `busca-cliente.tsx`, `nova-tarefa.tsx`, `novo-atendimento.tsx`, `escolha-*.tsx` | Formulários reaproveitados |

## Regras do frontend

1. **Português em tudo que a pessoa vê.** Nomes de código em camelCase (`CLAUDE.md`, regra 10).
2. **Dados sempre pela API** (`api()` de `_lib/api.ts`), nunca direto no Supabase pelo navegador. Erros vêm no formato `{ error: { code, message, details } }` e viram toast com `mensagemDeErro`.
3. **Consultas com chave estável** (`chaves` em `_lib/consultas.ts`). Depois de gravar, invalide a chave para as listas se atualizarem.
4. **Datas e horas no fuso da conta** (`eu.data.conta.fusoHorario`), com as funções de `_lib/formato.ts` (`hora`, `diaRelativo`, `chaveDia`…). Nunca use o fuso do navegador.
5. **Dado sensível nunca na tela.** CPF e saúde aparecem só como "Guardado cifrado" (regra 6). Número de WhatsApp aparece mascarado na conversa.
6. **Cores só pelos tokens** (`bg-primary`, `text-accent-foreground`, `bg-secondary`…). Nunca use hexadecimal da marca no código, senão o Kit de Marca não troca a cor. O grafite fixo (`#121216`) é aceito só nos balões da equipe.
7. **Acessibilidade.** Botão de ícone tem `aria-label`. Foco visível (`focus-visible:ring-[3px] focus-visible:ring-ring/50`). Texto com contraste AA (4,5:1). Animações com `motion-reduce:`.
8. **Telas fiéis ao canvas.** Toda mudança visual segue a prancha do canvas "CRM ColaresJur — nova proposta visual" e passa pela comparação lado a lado antes do merge (decisão de 18/12; ver abaixo).

## Kit de Marca (cor por conta)

- **Banco e API:** a conta guarda `conta.cor_marca` (`#rrggbb`, regra `conta_cor_marca_formato`; null = violeta padrão). O dono troca em **Configurações › Kit de Marca**, e `PATCH /api/v1/conta` grava com auditoria.
- **Cálculo dos tons:** `lib/tema.ts` calcula, a partir da cor:

  | Tom | Uso |
  | --- | --- |
  | `marca` | cor principal |
  | `clara` / `escura` | pontas do degradê |
  | `suave` / `suave2` | fundos claros |
  | `tinta` | texto da cor sobre o fundo claro, escurecido até 4,5:1 |
  | `tintaClara` | rótulo sobre o grafite |
  | `sobreMarca` | texto sobre o botão: branco ou grafite, o que der 4,5:1 |

- **Aplicação nas telas:** `TemaDaConta` escreve essas variáveis (`--primary`, `--primary-2`, `--primary-hover`, `--accent`, `--accent-2`, `--accent-foreground`, `--tinta-clara`, `--marca-shadow`, `--marca-brilho`) num `<style>`, só no tema claro.
- **Testes:** `tests/tema.test.ts` (contraste de todas as cores prontas e de cores claras) e `tests/conta.test.ts`.

## Como fazer uma tela nova ou mudar uma

1. **Desenhe primeiro no canvas.** Crie ou ajuste a prancha no canvas de design e combine com o dono.
2. **Copie a prancha.** Use os mesmos espaçamentos, tamanhos, raios e elementos (tabela no manual de identidade visual). Monte com as peças de `_componentes` e os tokens. Se precisar de uma peça nova, crie em `_componentes` e reaproveite.
3. **Use dados reais.** Se faltar um dado, crie a rota da API com teste (a tela nunca inventa número). Sem dado, mostre zerado ou "ainda sem dados".
4. **Confira na prévia local** (abaixo): tire foto da tela e ponha ao lado da prancha.
5. **Rode o que o CI roda:** `pnpm lint`, `pnpm format:check`, `pnpm typecheck` e `pnpm --filter web build`.
6. **Abra o PR** com a comparação lado a lado e atualize `docs/log-desenvolvimento.md` (regra 11). Merge só com o OK do dono olhando as imagens.

## Prévia local (conferir telas sem banco)

A prévia roda o app de verdade (`next dev`) com um servidor falso na frente, que finge o login do Supabase e responde a API com dados de exemplo. Serve para ver e fotografar as telas. Não tem dado real e nunca fala com o banco.

Para ligar, use dois terminais na pasta `apps/web`. No primeiro, o servidor falso, na porta 3000:

```bash
node scripts/previa/servidor.mjs
```

No segundo, o app, na porta 3001, apontando o Supabase para o servidor falso:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3000 NEXT_PUBLIC_SUPABASE_ANON_KEY=x \
SUPABASE_URL=http://127.0.0.1:3000 SUPABASE_ANON_KEY=x npx next dev -p 3001
```

Para tirar a foto de uma tela, com o relógio fixo em 18/12/2026 15:20, igual aos dados de exemplo:

```bash
python3 scripts/previa/foto.py /conversas conversas.png 900
```

Para fotografar um menu ou uma caixa aberta, passe os cliques em `CLICAR` (seletores do Playwright, separados por `||`):

```bash
CLICAR='[aria-label^="Etapa do funil"]' python3 scripts/previa/foto.py "/conversas?id=cv0" menu.png 900
```

Observações:

- **Endpoint sem dado de exemplo:** aparece no terminal do servidor como `SEM FIXTURE` e responde lista vazia. Para incluir o dado, acrescente o endpoint na função `api()` de `servidor.mjs`.
- **Requisitos:** a foto precisa do Playwright para Python e de um Chrome (variável `CHROME` com o caminho, se não for `/usr/bin/google-chrome`).
- **Comparação:** para comparar, junte a foto com a imagem da prancha lado a lado. O PR #50 tem o exemplo das 6 telas.

## Assistente (E21)

- Botão flutuante no canto inferior direito, em todas as telas (`_componentes/assistente.tsx`,
  montado na `moldura.tsx`), com notinha no hover e atalho Ctrl+K. Prancha "Assistente" no canvas.
- **Camada 1, sem IA:** `lib/assistente/interpretar.ts` (puro, testes em
  `tests/assistente.test.ts`) transforma a frase em comando: tarefa, mover de etapa, desqualificar,
  anotar, abrir ficha, processo, agenda, tarefas, leads, conversas, publicações, ajuda. Datas
  ("amanhã", "segunda", "dia 3", "03/01/2027", "daqui a 2 semanas") e horas ("14h", "9:30").
- A tela procura o cliente (`/contatos?q=`); com mais de um parecido, pergunta qual. Toda ação que
  muda dado mostra um cartão com **Confirmar** e chama a API com `origem: 'assistente'` (header
  `x-crm-origem`), que o banco grava em `registro_auditoria.origem`.
- Tarefa sem hora é de **dia inteiro** (`atividade.dia_inteiro`; vence 23:59 no fuso da conta).
- Camada 2 (IA, fornecedor trocável pelo `.env`) vem em PR próprio.

## Assinatura (E9)

- Ficha do cliente › cartão **Documentos** (`_componentes/assinatura/`): lista os envios, abre a
  janela **Enviar para assinatura** e o acompanhamento (linha do tempo, assinar como escritório,
  PDF, certificado, link de verificação). Pranchas "Assinatura · escritório" no canvas.
- Páginas públicas, fora do grupo `(juridico)` e sem sessão (`middleware.ts`): `/a/[token]` (passo a
  passo do cliente no celular, `components/assinatura/tela-assinatura.tsx`) e `/verificar`
  (`tela-verificar.tsx`). Pranchas "Assinatura · cliente no celular" e "certificado e verificação".
  Chamam só `/api/publico/*`; a cor e a logo vêm do Kit de Marca da conta do envio.
- Configurações › **Assinatura**: textos dos modelos e o que falta configurar no servidor.
- Prévia local: `/a/ler`, `/a/codigo`, `/a/selfie`, `/a/nome`, `/a/revisar`, `/a/pronto-final`
  mostram cada passo com dados de exemplo; `/clientes/ct1` tem os três envios.

## Telas e de onde vêm os dados

| Tela | Rotas principais |
| --- | --- |
| Início | `GET /inicio/resumo`, `/agenda/eventos` (hoje), `/atividades` (hoje e atrasadas), `/atendimento/conversas?status=humano&assumida=false` |
| Conversas | `/atendimento/conversas`, `/contagem`, `/:id`, `/:id/mensagens`, `POST /:id/assumir`, `/:id/devolver`, `/atendimento/modo`, `/atendimento/textos` |
| Jornada | `/pipelines`, `/negocios`, `POST /negocios/:id/mover` |
| Ficha do cliente | `/contatos/:id`, `/negocios?contatoId`, `/atividades?contatoId`, histórico e triagem |
| Agenda | `/agenda/eventos?de&ate`, `/agenda` (agenda da Deyzi e horários), `POST /agenda/reunioes` |
| Configurações | `/conta` (Kit de Marca e conta), `/pipelines`, `/membros`, `/servicos`, `/agenda`, `/atendimento/textos`, `/atendimento/follow-up` |

A lista completa das rotas da API está em [`core/endpoints-api.md`](core/endpoints-api.md).
