# Manual de identidade visual do CRM

Este manual diz como o CRM deve parecer e se comportar. Vale para quem desenha uma tela, para quem programa e para quem revisa um PR.

A fonte de verdade visual é o canvas **"CRM ColaresJur — nova proposta visual"**: Início, Conversas, Agenda, Jornada, Ficha do cliente e Kit de Marca. No código, os valores ficam em `apps/web/app/globals.css` (tokens) e em `apps/web/lib/tema.ts` (cor da marca). Como montar telas está em [`frontend.md`](frontend.md).

Versão 1, de 18/12/2026, com o visual "grafite + violeta" (PRs #48, #50 e #51).

---

## 1. A ideia em uma frase

**Escritório calmo e organizado: fundo cinza-claro, cartões brancos, grafite para o que importa e a cor da marca só para chamar a atenção.**

O visual foi tirado das referências trazidas pelo dono:
- painel claro com acento violeta e menu em pílula;
- telas de celular em preto e branco;
- gráficos com barras listradas.

Três princípios:

1. **Pouca cor, bem usada.** A cor da marca aparece no botão principal, nos contadores, no item em destaque e no "Deyzi". Todo o resto é cinza, branco e grafite.
2. **O mais importante fica em grafite.** A página ativa no menu, a próxima reunião, a tarefa atrasada e a mensagem da equipe ganham um cartão escuro (`#121216`) que salta aos olhos sem gritar.
3. **Números grandes, textos pequenos.** O número (48 leads, 86%, 17 contratos) vem grande, na fonte Outfit. A explicação vem pequena, em cinza.

---

## 2. Cores

### 2.1 Neutras (fixas)

| Nome | Hex | Token | Uso |
| --- | --- | --- | --- |
| Fundo | `#EEEEF2` | `--background` | Fundo de todas as telas |
| Cartão | `#FFFFFF` | `--card` | Cartões, menu, painéis |
| Grafite | `#121216` | `--foreground` | Texto principal, item ativo, cartão de destaque |
| Cinza de apoio | `#5F5E69` | `--muted-foreground` | Textos de apoio, rótulos, horas |
| Cinza-claro | `#F4F3F7` | `--secondary`, `--field` | Pílula do menu, campos, abas, linhas internas |
| Borda | `#E7E6EC` | `--border` | Borda de 1 px dos cartões |
| Célula | `#FBFBFD` / `#F7F6FA` | — | Dias da agenda (útil / fim de semana) e fundo das mensagens |
| Desligado | `#B9B8C4` | `--chart-3` | Barras neutras, pontos "sem dado" |

Contraste: o cinza de apoio sobre o fundo dá 5,7:1 e sobre o branco dá 6,4:1. Nunca use cinza mais claro do que isso em texto.

### 2.2 Cor da marca (troca por conta)

A cor padrão é o **violeta `#7C3AED`**. Cada empresa escolhe a sua no **Kit de Marca**, entre as cores prontas ou qualquer outra:

| Pronta | Hex |
| --- | --- |
| Violeta | `#7C3AED` |
| Azul | `#2563EB` |
| Verde | `#047857` |
| Terracota | `#C2410C` |
| Rosa | `#BE185D` |
| Grafite | `#3F3F46` |

Os tons derivados saem sozinhos de `lib/tema.ts`. Nunca escreva o hex da marca no código: use os tokens.

| Tom | Token | Como é calculado | Uso |
| --- | --- | --- | --- |
| Principal | `--primary` | a cor escolhida | Contadores, barra em destaque, anel, borda do dia de hoje |
| Degradê | `--primary-2` → `--primary-hover` | 12% mais clara → 14% mais escura | Botão principal, barra do mês atual |
| Texto no botão | `--primary-foreground` | branco ou grafite, o que der 4,5:1 | Texto sobre a cor |
| Claro | `--accent` | 90% branco | Selos, balão da Deyzi, conversa aberta, fundo do cartão da triagem |
| Claro forte | `--accent-2` | 80% branco | Halo do avatar, halo do ponto do gráfico |
| Tinta | `--accent-foreground` | escurecida até 4,8:1 sobre o claro | Texto de selos, "Deyzi", links |
| Tinta sobre grafite | `--tinta-clara` | 55% branco | Rótulo "Equipe" no balão escuro |
| Sombra da marca | `--marca-shadow`, `--marca-brilho` | a cor com 28% / 38% | Sombra do botão principal, brilho atrás do anel |

### 2.3 Cores de situação (fixas)

| Situação | Fundo | Texto | Exemplo |
| --- | --- | --- | --- |
| Bom / subiu | `emerald-100` | `emerald-800` | "+9 que a semana passada", "Leitura boa", "Com Antonio" |
| Atenção | `amber-100` | `amber-900` | "Espera a equipe · 1 h", "Leitura fraca" |
| Atraso dentro do grafite | — | `amber-300` | "Atrasada 1 h" no cartão escuro |
| Erro | — | `--destructive` (`#B42318`) | Mensagens de erro, "revogado" |
| Neutro | `--secondary` | grafite 75% | "Com a Deyzi", "Encerrada" |

---

## 3. Tipografia

| Papel | Fonte | Tamanho / peso | Exemplo |
| --- | --- | --- | --- |
| Título da página | Outfit | 30–34 px, 500, espaçamento −0,02em | "Boa tarde, Antonio", "Dezembro de 2026" |
| Número grande | Outfit | 44 px, 500, −0,03em, altura 1 | 48, 86%, 17 |
| Título de cartão | Inter | 15 px, 600 | "Leads da semana" |
| Texto | Inter | 14 px, 400–500 | Mensagens, nomes |
| Apoio | Inter | 12–13 px, 400, cinza de apoio | "Planejamento · marcada pela Deyzi" |
| Selo | Inter | 11 px, 600 | "Reunião marcada · qua 9:00" |
| Rótulo de seção | Inter | 11 px, 600, MAIÚSCULAS, +0,06em | (uso raro) |

As duas fontes ficam dentro do projeto (Inter pelo pacote, Outfit em `app/fontes` com licença OFL). Nada é baixado do Google.

---

## 4. Forma e espaço

| Elemento | Medida |
| --- | --- |
| Cartão | raio **24 px**, borda 1 px `#E7E6EC`, sem sombra (o padrão é `glass`), padding 20–24 px |
| Cartão interno / linha de lista | raio 14–18 px |
| Botões, menu, selos, campos de busca | **pílula** (raio total) |
| Campos de formulário | raio 14 px, fundo cinza-claro, sem borda, 40 px de altura |
| Espaço entre cartões | 20 px |
| Margem da tela | 24 px; conteúdo até **1392 px** de largura, centralizado |
| Altura dos botões | 40 px (normal), 44 px (principal e ícones redondos) |
| Avatar | 40 px na lista, 44 px no cabeçalho, 80 px na ficha |

Grade: as telas usam 12 colunas. Exemplos:
- **Início:** 5 + 3 + 4 na primeira linha, 8 + 4 na segunda.
- **Agenda:** 8 + 4.
- **Ficha:** 3 + 6 + 3.

---

## 5. Componentes

### 5.1 Menu no topo
- Barra branca em pílula.
- Logo à esquerda: a do Kit de Marca, ou a inicial em quadrado grafite.
- No centro, as páginas numa pílula cinza-claro. A página ativa fica numa pílula grafite com texto branco. O contador de Conversas vem na cor da marca, e o de Tarefas fica neutro.
- À direita, botões redondos de 44 px: busca, avisos (ponto da marca quando há conversa esperando), configurações (fica grafite quando ativo) e o avatar, que abre o menu da conta.
- O menu lateral não é mais usado (decisão de 18/12).

### 5.2 Botões
| Tipo | Visual | Quando |
| --- | --- | --- |
| Principal | degradê da marca, texto `sobreMarca`, sombra da marca | Uma ação principal por tela: "Cadastrar lead", "Nova reunião", "Enviar", "Salvar" |
| Escuro | grafite, texto branco | Ação forte secundária: "Abrir atendimento", "WhatsApp" na ficha |
| Contorno | branco com borda | Ações comuns: "Devolver ao bot", "Editar", "Hoje" |
| Fantasma | sem fundo, cinza ao passar o mouse | "+ Nova", "+ Novo atendimento" |
| Redondo | 40–44 px, branco com borda | Setas, ícones |

### 5.3 Cartão de destaque (grafite)
É para **uma** coisa por cartão: a próxima reunião, a tarefa atrasada ou o aviso "3 conversas esperam a equipe".
- Fundo `#121216`, texto branco e apoio em branco 65%.
- Botões internos em branco 15% (secundário) ou branco sólido (principal, como "Entrar no Meet").

### 5.4 Selos (etiquetas)
- Pílula de 11 px, peso 600, padding 2 × 8 px.
- Marca clara para coisas da Deyzi e reuniões. Âmbar para espera. Verde para coisas boas. Neutro para o resto.
- Selo de benefício: a cor do benefício a 12% de fundo.

### 5.5 Abas
| Tipo | Visual | Onde |
| --- | --- | --- |
| Pílula | fundo cinza-claro com a ativa em grafite (`AbasVidro`) | Kanban/Lista, Histórico |
| Sublinhada | texto com linha de 2 px da marca na ativa | Filtros da lista de conversas |
| Segmentada clara | fundo cinza com a ativa branca e sombra leve | Manual/Autônomo |

### 5.6 Gráficos
| Gráfico | Como é |
| --- | --- |
| Barras | Os valores comuns têm listras diagonais cinza (`hachura`). O valor em destaque (mês atual) usa o degradê da marca, com o número numa etiqueta grafite em cima. |
| Linha | Curva suave na cor da marca, com área em degradê de 26% a 0%. O pico tem ponto branco com borda da marca, halo e etiqueta grafite. |
| Anel | Arco em degradê da marca, resto em grafite 7%, número grande no centro e brilho da cor atrás (desfoque de 36 px). |
| Barras de etapa | Horizontais, 8 px, nas cores das etapas (marca, grafite, cinza). |
| Grade | Linhas tracejadas `--border`, rótulos 11 px em cinza de apoio. |

Sem dado: o cartão aparece **zerado** com "ainda sem dados". Nunca mostre número inventado.

### 5.7 Conversa
| Quem fala | Lado | Visual | Rótulo |
| --- | --- | --- | --- |
| Lead | esquerda | balão branco com borda, cantos 18/18/18/6 | — |
| Deyzi | direita | balão no claro da marca | "Deyzi" na tinta da marca |
| Equipe | direita | balão grafite com texto branco | "Equipe" em `--tinta-clara` |

- Fundo das mensagens `#FBFBFD`, com o dia numa pílula cinza.
- Campo de resposta em pílula cinza-claro e botão "Enviar" principal.

### 5.8 Agenda
| Elemento | Visual |
| --- | --- |
| Dia útil | fundo `#FBFBFD` com contorno de 1 px |
| Fim de semana | fundo `#F7F6FA` |
| Hoje | fundo branco, contorno de 2 px da marca e número num círculo da marca |
| Dia escolhido | contorno grafite |
| Compromisso da Deyzi | claro da marca com uma faixa de 3 px à esquerda |
| Compromisso da equipe | grafite |
| Compromisso do Google | cinza |

A legenda sempre aparece embaixo da grade.

---

## 6. Movimento

| Onde | Como | Valores |
| --- | --- | --- |
| Pílula do menu e das abas | Desliza com **mola**: passa um pouco do alvo (~3%) e assenta | `--mola-ios` (razão 0,72), 600 ms, em `translate` e `width` |
| Pílula do menu, no caminho | **Gota**: estica para os lados e achata, depois volta | `@keyframes gota`, 520 ms |
| Toque em item do menu | Encolhe para 94% enquanto apertado | `active:scale-[0.94]`, 300 ms |
| Botão principal | Brilho ao passar o mouse, encolhe 97% ao apertar | `--mola` |
| Cards que abrem (tooltip da agenda) | Entram com mola curta | `entrada-mola`, 350 ms |

Regras:
- O movimento começa **no clique**, sem esperar a página carregar.
- Nada pisca nem fica se mexendo sozinho.
- Com **"reduzir movimento"** ligado no sistema, nada anima (`motion-reduce:`).

---

## 7. Texto na interface (voz)

- **Português simples, frases curtas.** "3 conversas esperam a equipe", e não "Existem 3 conversas pendentes de atendimento humano".
- **Verbo no botão:** "Cadastrar lead", "Nova reunião", "Devolver ao bot", "Salvar".
- **Datas e horas do jeito brasileiro:** "qua 9:00", "hoje 13:20", "18/12", "Dezembro de 2026". Sempre no fuso da conta.
- **Sem jargão técnico na tela:** nada de "desfecho", "pipeline" ou "status". Use "Qualificado", "Jornada" e "Com a Deyzi".
- **A assistente se chama Deyzi.** Quem atende é "a equipe" ou o primeiro nome da pessoa ("Com Antonio").
- **Vazio explica e convida:** "Nenhuma reunião hoje.", "Escolha uma conversa na lista."

---

## 8. Faça e não faça

| Faça | Não faça |
| --- | --- |
| Usar os tokens (`bg-primary`, `text-accent-foreground`) | Escrever `#7C3AED` no código (o Kit de Marca para de funcionar) |
| Um botão principal por tela | Vários botões coloridos lado a lado |
| Um cartão grafite por bloco, para o mais urgente | Grafite em tudo (perde a força) |
| Número grande em Outfit com explicação pequena | Textão dentro de cartão |
| Mostrar zerado quando não há dado | Inventar ou estimar número |
| Comparar com a prancha do canvas antes do merge | Fazer o merge só com os testes passando |
| Testar com "reduzir movimento" ligado | Animação que depende de esperar a página |
| Usar os logos oficiais das redes (`public/redes`) | Desenhar logo de marca à mão |

---

## 9. Checklist de revisão de uma tela

- [ ] Segue a prancha do canvas (comparação lado a lado no PR).
- [ ] Só tokens de cor. Trocar a cor no Kit de Marca muda a tela toda.
- [ ] Cartões de 24 px, espaço de 20 px, conteúdo até 1392 px.
- [ ] Títulos e números em Outfit, o resto em Inter, nos tamanhos da seção 3.
- [ ] Um botão principal. Grafite só no destaque.
- [ ] Contraste AA em todo texto. Foco visível. `aria-label` nos ícones.
- [ ] Datas no fuso da conta. Nenhum dado sensível na tela.
- [ ] Estado vazio, carregando e erro desenhados.
- [ ] Animação com `motion-reduce`.
