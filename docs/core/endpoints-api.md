# CRM Core - Endpoints e API

# Endpoints da API — CRM Core

> **Estado em 13/12/2026.** Implementado em `/api/v1` (43 rotas): auth (`login`, `logout`, `me`,
> `esqueci-senha`, `redefinir-senha`, `trocar-senha`), conta (com `logo`), membros, contatos e
> telefones, serviços, pipelines e etapas, negócios (`mover`, `ganhar`, `perder`), atividades
> (`concluir`, `reabrir`), notas, `atendimento/conversas` (mensagens, `assumir`) e
> `integracoes/atendimento` (chave de API). Fora de `/api/v1`: `POST /api/interno/whatsapp`,
> webhook da Evolution só na rede interna do Docker. Ainda não implementados: empresas, anexos,
> campos personalizados, labels, importação, exportação, automações, auditoria (leitura), link de
> captura, dashboard e integrações Google. O formato de erro e as convenções abaixo valem para
> tudo. Detalhe atualizado em `apps/web/app/api/v1/README.md`.


## Convenções gerais

**Base URL:** `https://api.crmcore.com/v1`

**Autenticação:** sessão Supabase via cookie httpOnly. Em chamadas server-to-server, `Authorization: Bearer <jwt>`.

**Formato:** JSON. Datas em ISO 8601 UTC.

**Paginação:** `?page=1&limit=50` (default 50, max 200). Resposta inclui `meta: { page, limit, total, totalPages }`.

**Ordenação:** `?orderBy=criadoEm&order=desc`.

**Busca:** `?q=texto`.

**Filtros:** query params específicos por recurso.

**Erros:** formato único.

```json
{
  "error": {
    "code": "VALIDACAO",
    "message": "Telefone inválido",
    "details": [{ "field": "telefone", "message": "DDD obrigatório" }]
  }
}
```

**Códigos de erro:**

| HTTP | code | Significado |
| --- | --- | --- |
| 400 | VALIDACAO | Erro de validação |
| 401 | NAO_AUTENTICADO | Sem sessão |
| 403 | SEM_PERMISSAO | Sem permissão |
| 404 | NAO_ENCONTRADO | Recurso não existe |
| 409 | CONFLITO | Duplicidade ou regra de negócio |
| 422 | REGRA_NEGOCIO | Regra violada (ex.: 10ª etapa) |
| 429 | RATE_LIMIT | Muitas requisições |
| 500 | ERRO_INTERNO | Erro inesperado |

**Permissões:** `dono`, `admin`, `membro`. Quando não especificado, qualquer membro autenticado da conta pode.

---

## 1. Auth & Conta

### Autenticação

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/auth/cadastro` | Criar conta (público) |
| POST | `/auth/login` | Login (público) |
| POST | `/auth/logout` | Logout |
| POST | `/auth/recuperar-senha` | Enviar email de recuperação (público) |
| POST | `/auth/redefinir-senha` | Redefinir com token (público) |
| GET | `/auth/me` | Usuário logado + conta + papel |

**POST `/auth/cadastro`**

```json
// Request
{
  "nome": "Ana Silva",
  "email": "ana@advsilva.com.br",
  "senha": "senha123456",
  "nomeEmpresa": "Adv Silva"
}

// Response 201
{
  "usuario": { "id": "uuid", "nome": "Ana Silva", "email": "..." },
  "conta": { "id": "uuid", "nome": "Adv Silva", "slug": "adv-silva", "plano": "free" }
}
```

**GET `/auth/me`**

```json
{
  "usuario": { "id": "uuid", "nome": "Ana Silva", "email": "...", "papel": "dono" },
  "conta": { "id": "uuid", "nome": "Adv Silva", "slug": "adv-silva", "plano": "free", "fusoHorario": "America/Sao_Paulo" },
  "permissoes": {
    "podeImportar": true,
    "podeExportar": true,
    "podeConvidar": true,
    "podeAutomatizar": true,
    "podeVerAuditoria": true
  }
}
```

### Membros

| Método | Rota | Permissão |
| --- | --- | --- |
| GET | `/membros` | membro |
| POST | `/membros/convidar` | admin |
| POST | `/membros/convite/:token/aceitar` | público |
| PATCH | `/membros/:id` | admin |
| DELETE | `/membros/:id` | admin |
| POST | `/membros/transferir-propriedade` | dono |

**POST `/membros/convidar`**

```json
{
  "email": "bruno@advsilva.com.br",
  "papel": "admin"
}
```

### Conta

| Método | Rota | Permissão |
| --- | --- | --- |
| GET | `/conta` | membro |
| PATCH | `/conta` | admin (nome, slug, fuso) / dono (plano) |
| DELETE | `/conta` | dono |

---

## 2. Contatos

| Método | Rota | Descrição |
| --- | --- | --- |
| GET | `/contatos` | Listar |
| GET | `/contatos/:id` | Detalhe |
| POST | `/contatos` | Criar |
| PATCH | `/contatos/:id` | Atualizar |
| DELETE | `/contatos/:id` | Soft delete |

**GET `/contatos`**

Query params:

- `q` — busca em nome, email, telefone, empresa
- `origem` — manual, link, whatsapp, importacao
- `empresaId`
- `servicoId` — contatos que têm negócio com esse serviço
- `page`, `limit`, `orderBy`, `order`

**Response:**

```json
{
  "data": [
    {
      "id": "uuid",
      "nome": "João Pereira",
      "email": "joao@email.com",
      "empresa": { "id": "uuid", "nome": "Construtora Horizonte" },
      "telefonePrincipal": { "ddd": "11", "telefone": "987654321", "formatado": "(11) 98765-4321" },
      "servicos": [
        { "id": "uuid", "nome": "Previdenciário", "cor": "#2563EB" }
      ],
      "origem": "manual",
      "ultimaAtividade": "2026-10-12T14:00:00Z",
      "criadoEm": "2026-10-01T10:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 50, "total": 1, "totalPages": 1 }
}
```

**POST `/contatos`**

```json
{
  "nome": "João Pereira",
  "email": "joao@email.com",
  "empresaId": "uuid",
  "cargo": "Diretor",
  "observacoes": "Prefere contato após 18h",
  "telefones": [
    { "ddd": "11", "telefone": "987654321", "label": "celular", "principal": true },
    { "ddd": "11", "telefone": "33334444", "label": "comercial" }
  ],
  "camposPersonalizados": [
    { "campoId": "uuid", "valor": "123.456.789-00" }
  ]
}
```

Erros:

- `409 CONFLITO` — telefone já existe em outro contato da conta.

**PATCH `/contatos/:id`** — mesma estrutura, campos parciais.

**DELETE `/contatos/:id`** — soft delete. Resposta 204.

### Telefones

| Método | Rota |
| --- | --- |
| POST | `/contatos/:id/telefones` |
| PATCH | `/contatos/:id/telefones/:telefoneId` |
| DELETE | `/contatos/:id/telefones/:telefoneId` |
| POST | `/contatos/:id/telefones/:telefoneId/principal` |

### WhatsApp

| Método | Rota | Descrição |
| --- | --- | --- |
| GET | `/contatos/:id/whatsapp-link` | Retorna URL `wa.me` pré-preenchida |
| POST | `/contatos/:id/registro-rapido` | Registro pós-conversa |

**POST `/contatos/:id/registro-rapido`**

```json
{
  "resultado": "agendou",
  "resumo": "Cliente agendou reunião para dia 20",
  "proximaAcao": "Enviar proposta",
  "dataRetorno": "2026-10-20T14:00:00Z"
}
```

Cria uma `Atividade` do tipo `whatsapp` com `concluida = true`.

---

## 3. Empresas

| Método | Rota |
| --- | --- |
| GET | `/empresas` |
| GET | `/empresas/:id` |
| POST | `/empresas` |
| PATCH | `/empresas/:id` |
| DELETE | `/empresas/:id` |

**POST `/empresas`**

```json
{
  "nome": "Construtora Horizonte",
  "telefone": "1133334444",
  "email": "contato@horizonte.com.br",
  "site": "<https://horizonte.com.br>",
  "endereco": "Av. Paulista, 1000",
  "cidade": "São Paulo",
  "estado": "SP",
  "observacoes": ""
}
```

**GET `/empresas`** — query params: `q`, `cidade`, `estado`, `page`, `limit`.

**GET `/empresas/:id`** — retorna também `contatos` e `negocios` vinculados.

---

## 4. Serviços

| Método | Rota |
| --- | --- |
| GET | `/servicos` |
| POST | `/servicos` |
| PATCH | `/servicos/:id` |
| DELETE | `/servicos/:id` |
| POST | `/servicos/reordenar` |

**POST `/servicos`**

```json
{
  "nome": "Previdenciário",
  "cor": "#2563EB"
}
```

**POST `/servicos/reordenar`**

```json
{ "ids": ["uuid1", "uuid2", "uuid3"] }
```

**DELETE `/servicos/:id`** — só se nenhum negócio vinculado. Senão, `409 CONFLITO`. Alternativa: `PATCH` com `ativo: false`.

---

## 5. Pipelines e Etapas

### Pipelines

| Método | Rota |
| --- | --- |
| GET | `/pipelines` |
| GET | `/pipelines/:id` |
| POST | `/pipelines` |
| PATCH | `/pipelines/:id` |
| DELETE | `/pipelines/:id` |
| POST | `/pipelines/:id/padrao` |

### Etapas

| Método | Rota |
| --- | --- |
| GET | `/pipelines/:id/etapas` |
| POST | `/pipelines/:id/etapas` |
| PATCH | `/etapas/:id` |
| DELETE | `/etapas/:id` |
| POST | `/pipelines/:id/etapas/reordenar` |

**POST `/pipelines/:id/etapas`**

```json
{
  "nome": "Proposta",
  "tipo": "aberta"
}
```

Erros:

- `422 REGRA_NEGOCIO` — `"Você atingiu o limite de 9 etapas."`

**DELETE `/etapas/:id`** — só se nenhum negócio vinculado. Senão, `409 CONFLITO`.

---

## 6. Negócios

| Método | Rota |
| --- | --- |
| GET | `/negocios` |
| GET | `/negocios/:id` |
| POST | `/negocios` |
| PATCH | `/negocios/:id` |
| DELETE | `/negocios/:id` |
| POST | `/negocios/:id/mover` |
| POST | `/negocios/:id/ganhar` |
| POST | `/negocios/:id/perder` |

**GET `/negocios`**

Query params:

- `pipelineId`
- `etapaId`
- `servicoId`
- `contatoId`
- `status` — aberto, ganho, perdido
- `responsavelId`
- `valorMin`, `valorMax`
- `page`, `limit`

**Response:**

```json
{
  "data": [
    {
      "id": "uuid",
      "contato": { "id": "uuid", "nome": "João Pereira" },
      "empresa": { "id": "uuid", "nome": "Construtora Horizonte" },
      "servico": { "id": "uuid", "nome": "Previdenciário", "cor": "#2563EB" },
      "pipelineId": "uuid",
      "etapa": { "id": "uuid", "nome": "Proposta", "tipo": "aberta" },
      "valor": 3500.00,
      "moeda": "BRL",
      "dataFechamentoPrevista": "2026-11-15",
      "status": "aberto",
      "criadoEm": "2026-10-01T10:00:00Z"
    }
  ],
  "meta": { ... }
}
```

**POST `/negocios`**

```json
{
  "contatoId": "uuid",
  "empresaId": "uuid",
  "servicoId": "uuid",
  "pipelineId": "uuid",
  "etapaId": "uuid",
  "valor": 3500.00,
  "dataFechamentoPrevista": "2026-11-15",
  "observacoes": ""
}
```

**POST `/negocios/:id/mover`**

```json
{ "etapaId": "uuid", "ordem": 0 }
```

Dispara evento `negocio.etapa_alterada`.

**POST `/negocios/:id/ganhar`** / **`/perder`**

```json
{ "motivo": "Cliente assinou contrato" }
```

Dispara `negocio.ganho` ou `negocio.perdido`.

---

## 7. Atividades

| Método | Rota |
| --- | --- |
| GET | `/atividades` |
| GET | `/atividades/:id` |
| POST | `/atividades` |
| PATCH | `/atividades/:id` |
| DELETE | `/atividades/:id` |
| POST | `/atividades/:id/concluir` |
| POST | `/atividades/:id/reabrir` |

**GET `/atividades`**

Query params:

- `contatoId`
- `negocioId`
- `tipo`
- `concluida` — true/false
- `vencimento` — hoje, atrasadas, proximas, todas
- `page`, `limit`

**POST `/atividades`**

```json
{
  "tipo": "ligacao",
  "titulo": "Ligar para João sobre proposta",
  "descricao": "",
  "contatoId": "uuid",
  "negocioId": "uuid",
  "dataVencimento": "2026-10-15T14:00:00Z"
}
```

**POST `/atividades/:id/concluir`**

```json
{
  "resultado": "respondeu",
  "observacao": "Cliente pediu para retornar amanhã"
}
```

Dispara evento `atividade.concluida`.

---

## 8. Notas

| Método | Rota |
| --- | --- |
| GET | `/notas` |
| POST | `/notas` |
| PATCH | `/notas/:id` |
| DELETE | `/notas/:id` |

**POST `/notas`**

```json
{
  "conteudo": "Cliente prefere contato após 18h",
  "contatoId": "uuid",
  "negocioId": "uuid"
}
```

Regra: pelo menos um dos dois (`contatoId` ou `negocioId`) obrigatório.

---

## 9. Anexos

| Método | Rota |
| --- | --- |
| GET | `/anexos` |
| POST | `/anexos` |
| DELETE | `/anexos/:id` |
| GET | `/anexos/:id/download` |

**POST `/anexos`** — `multipart/form-data`

Campos:

- `arquivo` — binário
- `contatoId` / `negocioId` / `atividadeId` — pelo menos um
- Limite: 10 MB. Tipos: imagem, PDF, doc, planilha.

Response:

```json
{
  "id": "uuid",
  "nome": "contrato.pdf",
  "url": "https://...",
  "tipoMime": "application/pdf",
  "tamanhoBytes": 245000
}
```

---

## 10. Campos Personalizados

| Método | Rota |
| --- | --- |
| GET | `/campos-personalizados` |
| POST | `/campos-personalizados` |
| PATCH | `/campos-personalizados/:id` |
| DELETE | `/campos-personalizados/:id` |
| POST | `/campos-personalizados/reordenar` |

**GET `/campos-personalizados`** — query params: `entidade` (contato, empresa, negocio).

**POST `/campos-personalizados`**

```json
{
  "entidade": "contato",
  "label": "CPF",
  "tipo": "texto",
  "opcoes": null,
  "obrigatorio": false
}
```

**PATCH** — permite alterar `label`, `opcoes`, `obrigatorio`, `ordem`, `ativo`.

**DELETE** — remove campo e todos os valores. Confirmação obrigatória.

---

## 11. Personalização (labels)

| Método | Rota |
| --- | --- |
| GET | `/configuracao/labels` |
| PUT | `/configuracao/labels/:chave` |
| DELETE | `/configuracao/labels/:chave` |
| DELETE | `/configuracao/labels` |

**PUT `/configuracao/labels/:chave`**

```json
{ "valor": "Processo" }
```

**DELETE `/configuracao/labels/:chave`** — restaura padrão.

---

## 12. Importação

| Método | Rota |
| --- | --- |
| POST | `/importacoes/upload` |
| POST | `/importacoes/preview` |
| POST | `/importacoes/executar` |
| GET | `/importacoes` |
| GET | `/importacoes/:id` |
| GET | `/importacoes/:id/relatorio` |

Permissão: admin ou dono.

**POST `/importacoes/upload`** — `multipart/form-data`. Recebe arquivo, retorna `uploadId` temporário.

```json
{ "uploadId": "uuid", "nomeArquivo": "leads.csv", "tamanhoBytes": 45000 }
```

**POST `/importacoes/preview`**

```json
{
  "uploadId": "uuid",
  "mapeamento": {
    "Nome": "contato.nome",
    "Email": "contato.email",
    "Telefone": "contato.telefone",
    "Empresa": "empresa.nome",
    "Cidade": "empresa.cidade",
    "Estado": "empresa.estado",
    "Tags": "ignorar"
  },
  "politica": "atualizar"
}
```

Response:

```json
{
  "encodingDetectado": "windows-1252",
  "delimitadorDetectado": ",",
  "preview": [
    { "Nome": "João", "Email": "joao@email.com", "Telefone": "(11) 98765-4321" }
  ],
  "totalLinhas": 1500,
  "estimativas": {
    "contatosCriados": 1200,
    "contatosAtualizados": 200,
    "possiveisDuplicados": 100,
    "erros": 0
  }
}
```

**POST `/importacoes/executar`**

```json
{
  "uploadId": "uuid",
  "mapeamento": { ... },
  "politica": "atualizar"
}
```

Response 202:

```json
{ "importacaoId": "uuid", "status": "processando" }
```

**GET `/importacoes/:id`** — polling de progresso.

```json
{
  "id": "uuid",
  "status": "concluida",
  "linhasLidas": 1500,
  "contatosCriados": 1200,
  "contatosAtualizados": 200,
  "empresasCriadas": 45,
  "duplicadosIgnorados": 55,
  "erros": 0,
  "urlRelatorio": "https://..."
}
```

---

## 13. Exportação

| Método | Rota |
| --- | --- |
| POST | `/exportacoes` |
| GET | `/exportacoes` |
| GET | `/exportacoes/:id` |
| GET | `/exportacoes/:id/download` |

Permissão: admin ou dono.

**POST `/exportacoes`**

```json
{
  "entidade": "contato",
  "formato": "csv",
  "filtros": { "origem": "manual" }
}
```

Response 202:

```json
{ "exportacaoId": "uuid", "status": "processando" }
```

**GET `/exportacoes/:id`** — polling até `concluida`, com `url`.

---

## 14. Automações

| Método | Rota |
| --- | --- |
| GET | `/automacoes` |
| GET | `/automacoes/:id` |
| POST | `/automacoes` |
| PATCH | `/automacoes/:id` |
| DELETE | `/automacoes/:id` |
| POST | `/automacoes/:id/ativar` |
| POST | `/automacoes/:id/desativar` |
| POST | `/automacoes/:id/duplicar` |
| GET | `/automacoes/:id/execucoes` |

Permissão: admin ou dono.

**POST `/automacoes`**

```json
{
  "nome": "Tarefa ao ganhar negócio",
  "gatilho": "negocio.ganho",
  "condicoes": [
    { "campo": "valor", "operador": "maior", "valor": 5000 }
  ],
  "acoes": [
    {
      "tipo": "criar_tarefa",
      "parametros": {
        "titulo": "Onboarding",
        "tipo": "tarefa",
        "prazoDias": 2
      }
    }
  ]
}
```

Erros:

- `422 REGRA_NEGOCIO` — limite de automações do plano.
- `422 REGRA_NEGOCIO` — gatilho inválido.

**GET `/automacoes/:id/execucoes`** — lista `ExecucaoAutomacao` para auditoria.

```json
{
  "data": [
    {
      "id": "uuid",
      "status": "sucesso",
      "evento": { "negocioId": "uuid", "valor": 8000 },
      "iniciadoEm": "2026-10-12T14:00:00Z",
      "concluidoEm": "2026-10-12T14:00:02Z"
    }
  ]
}
```

---

## 15. Auditoria

| Método | Rota |
| --- | --- |
| GET | `/auditoria` |
| GET | `/auditoria/:entidade/:entidadeId` |
| GET | `/auditoria/exportar` |

Permissão: dono.

**GET `/auditoria`** — query params: `entidade`, `entidadeId`, `usuarioId`, `acao`, `de`, `ate`, `page`, `limit`.

```json
{
  "data": [
    {
      "id": "uuid",
      "usuario": { "id": "uuid", "nome": "Ana Silva" },
      "entidade": "contato",
      "entidadeId": "uuid",
      "acao": "atualizar",
      "campo": "email",
      "valorAnterior": "joao@antigo.com",
      "valorNovo": "joao@novo.com",
      "criadoEm": "2026-10-12T14:00:00Z"
    }
  ],
  "meta": { ... }
}
```

---

## 16. Link de Captura

### Público

| Método | Rota |
| --- | --- |
| GET | `/c/:slug` |
| POST | `/c/:slug` |

**POST `/c/:slug`**

```json
{
  "nome": "Carlos Lima",
  "whatsapp": "(21) 96543-2109",
  "empresa": "Transportadora Rápida",
  "interesse": "Consulta previdenciária",
  "observacao": "Indicação de amigo"
}
```

Rate limit: 10/min por IP, 100/h por slug. Honeypot invisível. Sem autenticação.

Response 201:

```json
{ "ok": true, "mensagem": "Cadastro feito. Obrigado!" }
```

Erros:

- `429 RATE_LIMIT`
- `404 NAO_ENCONTRADO` — slug inválido ou inativo

### Configuração

| Método | Rota | Permissão |
| --- | --- | --- |
| GET | `/configuracao/captura` | admin |
| PATCH | `/configuracao/captura` | admin |

**PATCH `/configuracao/captura`**

```json
{
  "ativo": true,
  "pipelineId": "uuid",
  "etapaId": "uuid",
  "mensagemConfirmacao": "Recebemos seu contato!",
  "camposVisiveis": ["nome", "whatsapp", "empresa", "interesse", "observacao"]
}
```

---

## 17. Início (dashboard)

| Método | Rota |
| --- | --- |
| GET | `/inicio/resumo` |

**Response:**

```json
{
  "contatosTotal": 156,
  "negociosAbertos": 23,
  "tarefasHoje": 5,
  "tarefas": [
    { "id": "uuid", "titulo": "Ligar para João", "tipo": "ligacao", "vencimento": "2026-10-14T14:00:00Z" }
  ],
  "ultimosContatos": [
    { "id": "uuid", "nome": "Carlos Lima", "telefone": "(21) 96543-2109", "criadoEm": "..." }
  ]
}
```

---

## 18. Integrações

### Textos padrão e modo de atendimento (módulo Atendimento)

PR #43, 18/12. Usuário logado, sob RLS; módulo Atendimento ativo.

| Método | Rota | Permissão |
| --- | --- | --- |
| GET | `/atendimento/textos` | membro: os da equipe e os seus (saudação primeiro) |
| POST | `/atendimento/textos` | membro: `{ titulo, texto, saudacao? }`; `daEquipe: true` só admin |
| PATCH | `/atendimento/textos/:id` | o dono do texto; da equipe, só admin |
| DELETE | `/atendimento/textos/:id` | o dono do texto; da equipe, só admin |
| GET / PUT | `/atendimento/modo` | cada um o seu: `{ modo: "manual" \| "autonomo" }` |

`POST /atendimento/conversas/:id/assumir` passa a devolver `saudacao`: `null` (sem saudação) ou
`{ modo, texto, enviada, erro? }` (manual: texto para o campo; autônomo: já enviado).

### Follow-up (módulo Atendimento)

PR #44, 18/12.

| Método | Rota | Permissão |
| --- | --- | --- |
| POST | `/atendimento/conversas/:id/devolver` | quem assumiu a conversa (ou admin): volta para o bot e começa o follow-up; devolve `followUp` (ou `null` com lembretes desligados) |
| GET | `/atendimento/follow-up` | membro: lembretes de cada funil (`personalizado: false` = padrão) |
| PUT | `/atendimento/follow-up/:pipelineId` | admin: `{ ativo, lembretes: [{ horas, texto }] }` (1 a 6) |

`GET /atendimento/conversas/:id` traz `followUp: { enviados, total, proximoEm } | null`.

### Google Agenda

Implementado em 16/12 (E12, PR #40) em `/agenda`, não em `/integracoes/google`: `/integracoes/*` é
o prefixo das rotas por chave de API (n8n, service_role); estas são rotas de usuário logado.
Cada usuário conecta a própria agenda; o admin escolhe qual a Deyzi usa e os horários que ela
oferece. O token fica cifrado (pgcrypto, `DADOS_SENSIVEIS_CHAVE`) e nunca volta para o navegador.

| Método | Rota | Permissão |
| --- | --- | --- |
| GET | `/agenda/google/conectar` | membro (navegação: redireciona para o login do Google) |
| GET | `/agenda/google/retorno` | membro (o Google volta aqui; confere o `state` em cookie) |
| GET | `/agenda` | membro (a própria; admin vê todas) |
| PATCH | `/agenda/:id` | `daDeyzi`: admin; `horarios`: admin ou o dono da agenda |
| DELETE | `/agenda/:id` | só o dono da agenda (revoga o acesso no Google) |
| GET | `/agenda/eventos?de=&ate=` | membro: reuniões do CRM da conta e, se conectou, os eventos da própria agenda do Google (até 62 dias; PR #41) |
| POST | `/agenda/reunioes` | membro: `{ titulo, inicio, duracaoMin, contatoId?, negocioId?, google? }`; com `google: true`, cria no Google Agenda do usuário com Meet (PR #41) |

As duas rotas de OAuth terminam em `/configuracoes?secao=agenda&agenda=<resultado>`
(`conectada`, `cancelado`, `expirado`, `sem-configuracao`, `sem-chave`, `sem-permissao-continua`, `erro`).

**GET `/agenda`**

```json
{
  "configurado": true,
  "padrao": { "dias": [1, 2, 3, 4, 5], "faixas": [{ "inicio": "09:00", "fim": "12:00" }, { "inicio": "14:00", "fim": "17:00" }], "duracaoMin": 30, "antecedenciaMin": 120, "diasUteis": 5, "quantos": 3 },
  "data": [
    {
      "id": "uuid",
      "usuarioId": "uuid",
      "nome": "Dr. Antonio",
      "email": "antonio@gmail.com",
      "daDeyzi": true,
      "horarios": { "dias": [1, 2, 3, 4, 5], "faixas": [], "duracaoMin": 30, "antecedenciaMin": 120, "diasUteis": 5, "quantos": 3 },
      "minha": true
    }
  ]
}
```

**PATCH `/agenda/:id`** — `{ "daDeyzi": true }` e/ou `{ "horarios": { ... } | null }` (null volta ao padrão). 204.

### ERP e Email (pós-MVP)

| Método | Rota |
| --- | --- |
| GET | `/integracoes` |
| POST | `/integracoes/:provedor/conectar` |
| DELETE | `/integracoes/:provedor` |

Provedores: `totvs`, `omie`, `bling`, `conta-azul`, `gmail`, `outlook`, `resend`, `sendgrid`.

---

## 19. Webhooks internos

Endpoints internos, autenticados por signature, não expostos ao cliente.

| Método | Rota | Origem |
| --- | --- | --- |
| POST | `/webhooks/google/calendar` | Push notification do Google |
| POST | `/webhooks/stripe` | Pagamentos (futuro) |

---

## 20. Healthcheck

| Método | Rota |
| --- | --- |
| GET | `/health` |
| GET | `/health/db` |

Resposta:

```json
{ "status": "ok", "versao": "1.0.0", "timestamp": "2026-10-14T..." }
```

---

## Mapa de eventos de domínio

Eventos que disparam automações e logs:

| Evento | Disparado em |
| --- | --- |
| `contato.criado` | POST `/contatos`, POST `/c/:slug` |
| `contato.atualizado` | PATCH `/contatos/:id` |
| `negocio.criado` | POST `/negocios`, POST `/c/:slug` |
| `negocio.etapa_alterada` | POST `/negocios/:id/mover` |
| `negocio.ganho` | POST `/negocios/:id/ganhar` |
| `negocio.perdido` | POST `/negocios/:id/perder` |
| `atividade.criada` | POST `/atividades` |
| `atividade.concluida` | POST `/atividades/:id/concluir` |
| `campo_personalizado.alterado` | PATCH contato/empresa/negócio |

---

## Resumo por módulo

| Módulo | Endpoints | Permissão principal |
| --- | --- | --- |
| Auth | 7 | público + membro |
| Membros | 6 | admin (dono em transferência) |
| Conta | 3 | admin / dono |
| Contatos | 5 + 4 telefones + 2 WhatsApp | membro |
| Empresas | 5 | membro |
| Serviços | 5 | membro |
| Pipelines e Etapas | 10 | membro |
| Negócios | 8 | membro |
| Atividades | 7 | membro |
| Notas | 4 | membro |
| Anexos | 4 | membro |
| Campos personalizados | 5 | admin |
| Personalização (labels) | 4 | admin |
| Importação | 6 | admin |
| Exportação | 4 | admin |
| Automações | 9 | admin |
| Auditoria | 3 | dono |
| Link de captura | 2 + 2 config | público + admin |
| Início | 1 | membro |
| Integrações | 4 (Google) | membro |
| Healthcheck | 2 | público |

**Total:** ~100 endpoints.

---

## Decisões que ficam

1. **REST, não GraphQL.** Simples e suficiente.
2. **Versionamento na URL** (`/v1`). Futuro `/v2` sem quebrar.
3. **Sessão por cookie httpOnly.** JWT só para server-to-server.
4. **Paginação sempre.** Sem retorno de lista infinita.
5. **Erros padronizados.** Código legível por máquina + mensagem legível por humano.
6. **Permissões checadas na API e no banco (RLS).** Defesa em profundidade.
7. **Importação e exportação assíncronas.** Polling até concluir.
8. **Link de captura é rota pública.** Sem autenticação, com rate limit.
9. **Webhooks internos fora do `/v1`.** Não versionados para cliente.
10. **Eventos de domínio nomeados.** Base para automações.

---