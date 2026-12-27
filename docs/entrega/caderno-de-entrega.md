# Caderno de entrega — modelo

Este é o modelo do caderno que o cliente recebe no fim da implantação. Copie para uma pasta do
cliente (nunca para o repositório), preencha e entregue **impresso ou num pendrive cifrado
(BitLocker To Go)**. Ele não guarda senha nem chave: só diz **onde** cada uma está e **quem** é o
dono.

Regra do projeto (regra 12 do `CLAUDE.md`): nenhum custo mensal obrigatório, tudo em nome do
cliente desde o primeiro dia. Se algum item abaixo estiver em nome da consultoria, a entrega não
está pronta.

---

## 1. Identificação

| Campo | Preencher |
| --- | --- |
| Cliente (razão social e CNPJ) | |
| Responsável pelo sistema no cliente | |
| Data da entrega | |
| Fim da garantia (ex.: 90 dias) | |
| Endereço do sistema | `https://crm.<dominio-do-cliente>` |
| Versão entregue (commit) | |

## 2. Máquina

| Campo | Preencher |
| --- | --- |
| Onde fica o PC/servidor | |
| Modelo e configuração | |
| Usuário do Windows que fica logado | |
| BitLocker ligado? Onde está a chave de recuperação | (a chave fica com o cliente, nunca neste caderno) |
| Nobreak | |
| Pasta do sistema | `C:\crm-core` |

## 3. Contas (todas no e-mail do cliente, com verificação em duas etapas no celular dele)

| Serviço | Para que serve | Plano | E-mail dono da conta | 2 etapas ligada? |
| --- | --- | --- | --- | --- |
| Registro do domínio | endereço do sistema e e-mail | anual, pago pelo cliente | | |
| Cloudflare | túnel (publicar na internet) e, se usar, IA (Workers AI) | grátis | | |
| Resend | e-mail de "esqueci minha senha" e alertas | grátis | | |
| Groq | IA do bot (entender áudio e respostas soltas) | grátis | | |
| Google Cloud | Google Agenda e Meet das reuniões | grátis | | |
| Meta (Facebook/Instagram) | mensagens do Instagram e do Facebook | grátis | | |
| WhatsApp | número do bot: Evolution (não oficial) ou API oficial | Evolution grátis; oficial pago pelo cliente à Meta | | |
| GitHub (opcional) | monitor de disponibilidade | grátis | | |
| DJEN (CNJ) | publicações em nome dos advogados | grátis, sem conta: só cadastrar a OAB em Configurações › Publicações | — | — |
| DataJud (CNJ) | andamento dos processos | grátis, sem conta: chave pública do CNJ no `.env` (guia do servidor, passo 15) | — | — |
| Assinatura digital | contrato, procuração e declaração pelo celular | grátis, sem conta: usa o WhatsApp da Deyzi, o Resend e a chave dos dados sensíveis; modelos em Configurações › Assinatura (guia do servidor, passo 16) | — | — |
| OpenStreetMap (Nominatim) | cidade da assinatura a partir da localização | grátis, sem conta; `GEOCODIFICACAO_URL` vazio desliga | — | — |

Se o cliente optou por algum serviço pago (WhatsApp oficial, IA paga, nuvem), anotar aqui o
fornecedor, o valor e o cartão **do cliente** usado:

| Serviço pago opcional | Fornecedor | Custo aproximado | Pago por |
| --- | --- | --- | --- |
| | | | |

## 4. Onde ficam as chaves

Todas as chaves ficam **só** no arquivo `C:\crm-core\infra\local\.env` do PC do cliente. Para
ver ou trocar: menu Iniciar › digitar "PowerShell" › Enter, e depois:

```powershell
notepad C:\crm-core\infra\local\.env
```

| Chave no `.env` | De qual conta vem |
| --- | --- |
| `CLOUDFLARE_TUNNEL_TOKEN` | Cloudflare › Zero Trust › Tunnels |
| `RESEND_API_KEY` | Resend › API Keys |
| `GROQ_API_KEY` | Groq › API Keys |
| `DATAJUD_CHAVE` | chave pública do CNJ (datajud-wiki.cnj.jus.br/api-publica/acesso) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud › Credenciais |
| `META_APP_SECRET`, `META_PAGE_TOKEN` e demais `META_*` | Meta for Developers |
| `EVOLUTION_API_KEY` | gerada pelo setup (WhatsApp não oficial) |
| `DADOS_SENSIVEIS_CHAVE` | gerada pelo setup; **sem ela, CPF, dados de saúde, PDFs assinados e selfies não podem ser lidos** |
| `POSTGRES_PASSWORD`, `JWT_SECRET` e chaves do Supabase | geradas pelo setup |

O `.env` também vai dentro do pacote de migração (`infra/local/MIGRAR.md`), que só pode ficar num
pendrive cifrado. Nunca mandar o `.env` por e-mail, WhatsApp ou nuvem.

## 5. Backup e restauração

| Campo | Preencher |
| --- | --- |
| Backup automático | todo dia às 18:00, em `BACKUP_DIR` do `.env` |
| Cópia externa (semanal) | onde: HD externo / Google Drive do cliente |
| Quem faz a cópia externa | |
| Último teste de restauração | data e quem fez |

Como restaurar: `infra/local/README.md`, seção "Restaurar um backup". Como mudar de PC:
`infra/local/MIGRAR.md`.

## 6. Ligar, desligar e atualizar

- Ligar tudo: o sistema sobe sozinho quando o usuário do Windows entra (passo 7 do
  `infra/local/README.md`).
- Ligar e desligar o bot: passo 12.2 do mesmo guia.
- Atualizar: seção "Atualizar o sistema" do mesmo guia. Depois da garantia, atualizar é
  responsabilidade do cliente ou de um pacote de horas contratado.

## 7. Garantia e suporte

- Garantia até a data da seção 1: correções de defeitos incluídas.
- Depois: suporte e atualização só sob demanda (pacote de horas ou hora avulsa), sem
  mensalidade.
- Sem manutenção contratada, as atualizações de segurança são responsabilidade do cliente.

## 8. Riscos que o cliente conhece (assinar)

- PC desligado, sem luz ou sem internet = sistema fora do ar.
- WhatsApp pela Evolution não é oficial: o número pode ser bloqueado pelo WhatsApp.
- Planos grátis podem mudar de limite ou acabar; o sistema foi feito para perder só aquele
  recurso e trocar de fornecedor por configuração.
- Backup só protege se a cópia externa for feita.

| Ciente | Nome | Data | Assinatura |
| --- | --- | --- | --- |
| Cliente | | | |
| Consultoria | | | |
