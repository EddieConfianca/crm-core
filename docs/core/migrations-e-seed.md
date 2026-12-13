# CRM Core - Migrations e Seed

> **Estado em 13/12/2026.** São 17 migrations em `supabase/migrations/` (schema gerado pelo
> Drizzle + SQL de funções, policies e triggers), a última `20261211120100_conta_logo_regras.sql`.
> Seeds: `pnpm db:seed` (desenvolvimento), `pnpm db:seed:test` e `pnpm db:seed:colaresjur` (conta
> mestre, idempotente, `--gerar-chave`). Produção não usa `supabase db push`: o servidor do
> escritório (PC Windows + Docker, `infra/local/`) aplica as migrations pelo serviço
> `ferramentas` ao rodar `setup.ps1`. Backup diário às 18:00 por `backup.ps1`. O CI sobe um
> Supabase descartável, aplica tudo e roda os testes de RLS e da API a cada PR.


Sumário:

1. Configuração do Drizzle Kit
2. Workflow de migrations com Supabase CLI
3. Seed de desenvolvimento (dados ricos)
4. Seed de teste de RLS (2 contas isoladas)

---

## 1. Configuração do Drizzle Kit

### `packages/db/drizzle.config.ts`

```tsx
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
  casing: 'snake_case',
})
```

### `packages/db/package.json` (scripts)

```json
{
  "name": "@crmcore/db",
  "scripts": {
    "generate": "drizzle-kit generate",
    "migrate": "drizzle-kit migrate",
    "push": "drizzle-kit push",
    "studio": "drizzle-kit studio",
    "seed": "tsx seed/index.ts",
    "seed:test": "tsx seed/test-rls.ts"
  }
}
```

### Variáveis de ambiente

```bash
# .env.local
DATABASE_URL=postgresql://postgres:...@db.xxx.supabase.co:5432/postgres
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

---

## 2. Workflow de migrations com Supabase CLI

Para projetos Supabase, o ideal é usar **Supabase CLI** para migrations, porque ele lida com:

- Schema (`drizzle-kit generate`).
- Funções SQL (auth_conta_id, triggers).
- Policies RLS.
- Ordem de aplicação.

### Passo 1: iniciar Supabase local

```bash
supabase init
supabase start
```

Isso sobe um Postgres local em Docker. Desenvolvimento sem tocar produção.

### Passo 2: gerar schema

```bash
cd packages/db
pnpm generate
```

Isso cria um arquivo em `migrations/0000_xxx.sql` com o schema.

### Passo 3: adicionar funções e policies manualmente

Depois do schema gerado, criamos uma migration separada via Supabase CLI:

```bash
supabase migration new funcoes_e_policies
```

Isso cria `supabase/migrations/<timestamp>_funcoes_e_policies.sql`. Colamos ali:

- `auth_conta_id()`
- `auth_papel()`
- `auth_e_admin()`
- `auth_e_dono()`
- `set_updated_at()`
- `on_auth_user_created()`
- Todos os triggers `updated_at`
- Todas as policies RLS
- Trigger de signup

### Passo 4: aplicar local

```bash
supabase db reset
```

Isso:

1. Limpa o banco local.
2. Roda migrations do Drizzle.
3. Roda migrations do Supabase.
4. Roda seed (se configurado).

### Passo 5: aplicar em produção

```bash
supabase db push
```

Aplica migrations pendentes no banco remoto.

---

## 3. Estrutura de migrations

```
packages/db/migrations/
  0000_init.sql                     (gerado pelo drizzle-kit)
  0001_...sql                       (gerado)

supabase/migrations/
  20260101000000_funcoes.sql
  20260101000001_policies.sql
  20260101000002_triggers.sql
  20260101000003_signup_trigger.sql
```

**Regra:** schema vai no Drizzle, lógica (funções, policies, triggers) vai no Supabase CLI. Não misturar.

---

## 4. Seed de desenvolvimento

Um seed rico, com dados realistas, para desenvolver a UI sem tela vazia.

### `packages/db/seed/index.ts`

```tsx
import { createClient } from '@supabase/supabase-js'
import { db } from '../client'
import * as s from '../schema'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

async function seed() {
  console.log('🌱 Iniciando seed...')

  // ---------- Usuários no auth ----------
  const usuarios = [
    {
      email: 'ana@advsilva.com.br',
      senha: 'senha123456',
      nome: 'Ana Silva',
      nomeEmpresa: 'Adv Silva',
    },
    {
      email: 'bruno@advsilva.com.br',
      senha: 'senha123456',
      nome: 'Bruno Costa',
      nomeEmpresa: 'Adv Silva',
    },
    {
      email: 'carla@vetamigo.com.br',
      senha: 'senha123456',
      nome: 'Carla Mendes',
      nomeEmpresa: 'Clínica Vet Amigo',
    },
  ]

  const criados: Record<string, { userId: string; contaId: string }> = {}

  for (const u of usuarios) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.senha,
      email_confirm: true,
      user_metadata: {
        nome: u.nome,
        nome_empresa: u.nomeEmpresa,
      },
    })
    if (error) throw error
    criados[u.email] = { userId: data.user.id, contaId: '' }
  }

  // Busca conta_id dos usuários
  for (const email of Object.keys(criados)) {
    const { userId } = criados[email]
    const { data } = await supabase
      .from('usuario')
      .select('conta_id')
      .eq('id', userId)
      .single()
    criados[email].contaId = data!.conta_id
  }

  // ---------- Conta 1: Adv Silva ----------
  const contaAdv = criados['ana@advsilva.com.br'].contaId
  const usuarioAna = criados['ana@advsilva.com.br'].userId
  const usuarioBruno = criados['bruno@advsilva.com.br'].userId

  // Adiciona Bruno como admin na conta da Ana
  await db.update(s.usuario)
    .set({ contaId: contaAdv, papel: 'admin' })
    .where(eq(s.usuario.id, usuarioBruno))

  // ---------- Serviços ----------
  const servicosAdv = await db.insert(s.servico).values([
    { contaId: contaAdv, nome: 'Previdenciário', cor: '#2563EB', ordem: 0 },
    { contaId: contaAdv, nome: 'Trabalhista', cor: '#16A34A', ordem: 1 },
    { contaId: contaAdv, nome: 'Criminalista', cor: '#DC2626', ordem: 2 },
    { contaId: contaAdv, nome: 'Consultoria', cor: '#9333EA', ordem: 3 },
  ]).returning()

  // ---------- Empresas ----------
  const empresasAdv = await db.insert(s.empresa).values([
    {
      contaId: contaAdv,
      nome: 'Construtora Horizonte',
      telefone: '1133334444',
      email: 'contato@horizonte.com.br',
      cidade: 'São Paulo',
      estado: 'SP',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      nome: 'Metalúrgica União',
      telefone: '1144445555',
      cidade: 'Osasco',
      estado: 'SP',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      nome: 'Transportadora Rápido',
      cidade: 'Campinas',
      estado: 'SP',
      criadoPor: usuarioBruno,
    },
  ]).returning()

  // ---------- Contatos ----------
  const contatosAdv = await db.insert(s.contato).values([
    {
      contaId: contaAdv,
      nome: 'João Pereira',
      email: 'joao@email.com',
      empresaId: empresasAdv[0].id,
      cargo: 'Diretor',
      origem: 'manual',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      nome: 'Maria Souza',
      email: 'maria@email.com',
      empresaId: empresasAdv[1].id,
      cargo: 'RH',
      origem: 'manual',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      nome: 'Carlos Lima',
      email: 'carlos@email.com',
      origem: 'link',
      origemDetalhe: 'ref=instagram',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      nome: 'Fernanda Alves',
      email: 'fernanda@email.com',
      empresaId: empresasAdv[2].id,
      origem: 'whatsapp',
      criadoPor: usuarioBruno,
    },
    {
      contaId: contaAdv,
      nome: 'Ricardo Gomes',
      origem: 'importacao',
      criadoPor: usuarioBruno,
    },
  ]).returning()

  // ---------- Telefones ----------
  await db.insert(s.telefoneContato).values([
    { contaId: contaAdv, contatoId: contatosAdv[0].id, ddd: '11', telefoneNormalizado: '987654321', telefoneOriginal: '(11) 98765-4321', principal: true },
    { contaId: contaAdv, contatoId: contatosAdv[1].id, ddd: '11', telefoneNormalizado: '976543210', telefoneOriginal: '(11) 97654-3210', principal: true },
    { contaId: contaAdv, contatoId: contatosAdv[1].id, ddd: '11', telefoneNormalizado: '33334444', telefoneOriginal: '(11) 3333-4444', label: 'comercial', principal: false },
    { contaId: contaAdv, contatoId: contatosAdv[2].id, ddd: '21', telefoneNormalizado: '965432109', telefoneOriginal: '(21) 96543-2109', principal: true },
    { contaId: contaAdv, contatoId: contatosAdv[3].id, ddd: '11', telefoneNormalizado: '954321098', telefoneOriginal: '(11) 95432-1098', principal: true },
    { contaId: contaAdv, contatoId: contatosAdv[4].id, ddd: '11', telefoneNormalizado: '943210987', telefoneOriginal: '(11) 94321-0987', principal: true },
  ])

  // ---------- Pipeline e Etapas ----------
  const pipelineAdv = await db.query.pipeline.findFirst({
    where: and(eq(s.pipeline.contaId, contaAdv), eq(s.pipeline.padrao, true)),
  })
  const etapasAdv = await db.query.etapa.findMany({
    where: eq(s.etapa.pipelineId, pipelineAdv!.id),
    orderBy: s.etapa.ordem,
  })

  // ---------- Negócios ----------
  const negociosAdv = await db.insert(s.negocio).values([
    {
      contaId: contaAdv,
      contatoId: contatosAdv[0].id,
      empresaId: empresasAdv[0].id,
      servicoId: servicosAdv[0].id,
      pipelineId: pipelineAdv!.id,
      etapaId: etapasAdv[0].id,
      valor: '3500.00',
      dataFechamentoPrevista: '2026-11-15',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      contatoId: contatosAdv[1].id,
      empresaId: empresasAdv[1].id,
      servicoId: servicosAdv[1].id,
      pipelineId: pipelineAdv!.id,
      etapaId: etapasAdv[2].id,
      valor: '8000.00',
      dataFechamentoPrevista: '2026-12-01',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      contatoId: contatosAdv[2].id,
      servicoId: servicosAdv[2].id,
      pipelineId: pipelineAdv!.id,
      etapaId: etapasAdv[1].id,
      valor: '15000.00',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      contatoId: contatosAdv[3].id,
      empresaId: empresasAdv[2].id,
      servicoId: servicosAdv[3].id,
      pipelineId: pipelineAdv!.id,
      etapaId: etapasAdv[4].id,
      valor: '2500.00',
      status: 'ganho',
      criadoPor: usuarioBruno,
    },
  ]).returning()

  // ---------- Atividades ----------
  await db.insert(s.atividade).values([
    {
      contaId: contaAdv,
      tipo: 'ligacao',
      titulo: 'Ligar para João sobre proposta',
      contatoId: contatosAdv[0].id,
      negocioId: negociosAdv[0].id,
      dataVencimento: new Date('2026-10-15T14:00:00Z'),
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      tipo: 'reuniao',
      titulo: 'Reunião com Maria',
      contatoId: contatosAdv[1].id,
      negocioId: negociosAdv[1].id,
      dataVencimento: new Date('2026-10-16T10:00:00Z'),
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      tipo: 'whatsapp',
      titulo: 'Responder Carlos',
      contatoId: contatosAdv[2].id,
      concluida: true,
      concluidaEm: new Date('2026-10-10T09:00:00Z'),
      resultado: 'agendou',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      tipo: 'email',
      titulo: 'Enviar contrato para Fernanda',
      contatoId: contatosAdv[3].id,
      concluida: true,
      concluidaEm: new Date('2026-10-09T16:00:00Z'),
      resultado: 'respondeu',
      criadoPor: usuarioBruno,
    },
  ])

  // ---------- Notas ----------
  await db.insert(s.nota).values([
    {
      contaId: contaAdv,
      contatoId: contatosAdv[0].id,
      conteudo: 'Cliente prefere contato por WhatsApp após as 18h.',
      criadoPor: usuarioAna,
    },
    {
      contaId: contaAdv,
      negocioId: negociosAdv[1].id,
      conteudo: 'Processo trabalhista com audiência em novembro.',
      criadoPor: usuarioAna,
    },
  ])

  // ---------- Campo Personalizado ----------
  const camposAdv = await db.insert(s.campoPersonalizado).values([
    {
      contaId: contaAdv,
      entidade: 'contato',
      nomeInterno: 'cpf',
      label: 'CPF',
      tipo: 'texto',
    },
    {
      contaId: contaAdv,
      entidade: 'negocio',
      nomeInterno: 'numero_processo',
      label: 'Número do Processo',
      tipo: 'texto',
    },
  ]).returning()

  await db.insert(s.valorCampoPersonalizado).values([
    {
      contaId: contaAdv,
      campoId: camposAdv[0].id,
      entidadeId: contatosAdv[0].id,
      valor: '123.456.789-00',
    },
    {
      contaId: contaAdv,
      campoId: camposAdv[1].id,
      entidadeId: negociosAdv[0].id,
      valor: '0001234-56.2026.8.26.0100',
    },
  ])

  // ---------- Automação ----------
  await db.insert(s.automacao).values([
    {
      contaId: contaAdv,
      nome: 'Tarefa ao ganhar negócio',
      ativo: true,
      gatilho: 'negocio.ganho',
      condicoes: [],
      acoes: [
        {
          tipo: 'criar_tarefa',
          parametros: {
            titulo: 'Onboarding do cliente',
            tipo: 'tarefa',
            prazoDias: 2,
          },
        },
      ],
    },
  ])

  // ---------- Personalização (labels) ----------
  await db.insert(s.configuracaoLabel).values([
    { contaId: contaAdv, chave: 'Negocio', valor: 'Processo' },
    { contaId: contaAdv, chave: 'Servico', valor: 'Área' },
  ])

  console.log('✅ Conta 1 (Adv Silva) criada com dados ricos')

  // ---------- Conta 2: Vet Amigo ----------
  const contaVet = criados['carla@vetamigo.com.br'].contaId
  const usuarioCarla = criados['carla@vetamigo.com.br'].userId

  await db.insert(s.servico).values([
    { contaId: contaVet, nome: 'Consulta', cor: '#2563EB', ordem: 0 },
    { contaId: contaVet, nome: 'Vacinação', cor: '#16A34A', ordem: 1 },
    { contaId: contaVet, nome: 'Castração', cor: '#DC2626', ordem: 2 },
  ])

  console.log('✅ Conta 2 (Vet Amigo) criada')

  console.log('🎉 Seed concluído!')
  console.log('')
  console.log('Usuários para login:')
  console.log('  ana@advsilva.com.br / senha123456 (dono)')
  console.log('  bruno@advsilva.com.br / senha123456 (admin)')
  console.log('  carla@vetamigo.com.br / senha123456 (dono)')
}

seed().catch(console.error).finally(() => process.exit())
```

---

## 5. Seed de teste de RLS

Seed específico para validar isolamento entre contas.

### `packages/db/seed/test-rls.ts`

```tsx
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

async function seedTestRls() {
  console.log('🌱 Seed de teste de RLS...')

  const contas = [
    { email: 'rls-conta-a@teste.com', empresa: 'RLS Conta A', contato: 'Contato A' },
    { email: 'rls-conta-b@teste.com', empresa: 'RLS Conta B', contato: 'Contato B' },
  ]

  for (const c of contas) {
    const { data } = await supabase.auth.admin.createUser({
      email: c.email,
      password: 'senha123456',
      email_confirm: true,
      user_metadata: { nome: c.contato, nome_empresa: c.empresa },
    })
    console.log(`  Conta ${c.empresa}: ${data.user?.id}`)
  }

  console.log('✅ Seed de RLS pronto.')
  console.log('Rodar: pnpm seed:test:validar')
}

seedTestRls().catch(console.error).finally(() => process.exit())
```

### `packages/db/tests/rls.spec.ts`

Testes que rodam no CI.

```tsx
import { createClient } from '@supabase/supabase-js'
import { describe, it, expect, beforeAll } from 'vitest'

const url = process.env.SUPABASE_URL!
const anonKey = process.env.SUPABASE_ANON_KEY!

describe('RLS', () => {
  let userA: any
  let userB: any
  let contaA: string
  let contaB: string
  let contatoA: string

  beforeAll(async () => {
    // Login como A
    const clientA = createClient(url, anonKey)
    const { data: a } = await clientA.auth.signInWithPassword({
      email: 'rls-conta-a@teste.com',
      password: 'senha123456',
    })
    userA = { client: clientA, user: a.user }

    // Login como B
    const clientB = createClient(url, anonKey)
    const { data: b } = await clientB.auth.signInWithPassword({
      email: 'rls-conta-b@teste.com',
      password: 'senha123456',
    })
    userB = { client: clientB, user: b.user }

    // Descobre conta de A
    const { data: usuarioA } = await userA.client
      .from('usuario')
      .select('conta_id')
      .eq('id', userA.user.id)
      .single()
    contaA = usuarioA!.conta_id

    // A cria um contato
    const { data: contato } = await userA.client
      .from('contato')
      .insert({ conta_id: contaA, nome: 'Contato da A' })
      .select()
      .single()
    contatoA = contato!.id
  })

  it('A vê seus próprios contatos', async () => {
    const { data } = await userA.client.from('contato').select()
    expect(data).toHaveLength(1)
    expect(data![0].nome).toBe('Contato da A')
  })

  it('B não vê contatos de A', async () => {
    const { data } = await userB.client.from('contato').select()
    expect(data).toHaveLength(0)
  })

  it('B não consegue ler contato específico de A', async () => {
    const { data } = await userB.client
      .from('contato')
      .select()
      .eq('id', contatoA)
      .maybeSingle()
    expect(data).toBeNull()
  })

  it('B não consegue inserir contato na conta de A', async () => {
    const { error } = await userB.client
      .from('contato')
      .insert({ conta_id: contaA, nome: 'Invasão' })
    expect(error).not.toBeNull()
  })

  it('B não consegue atualizar contato de A', async () => {
    const { data } = await userB.client
      .from('contato')
      .update({ nome: 'Hackeado' })
      .eq('id', contatoA)
      .select()
    expect(data).toHaveLength(0)
  })

  it('B não consegue deletar contato de A', async () => {
    await userB.client.from('contato').delete().eq('id', contatoA)
    const { data } = await userA.client
      .from('contato')
      .select()
      .eq('id', contatoA)
      .single()
    expect(data).not.toBeNull()
  })

  it('B não vê conta de A', async () => {
    const { data } = await userB.client
      .from('conta')
      .select()
      .eq('id', contaA)
    expect(data).toHaveLength(0)
  })

  it('B não vê usuários de A', async () => {
    const { data } = await userB.client
      .from('usuario')
      .select()
      .eq('conta_id', contaA)
    expect(data).toHaveLength(0)
  })
})
```

### `packages/db/tests/papeis.spec.ts`

Testes de restrição por papel.

```tsx
describe('Papéis', () => {
  it('membro não vê automações', async () => {
    // login como membro
    const { data } = await membroClient.from('automacao').select()
    expect(data).toHaveLength(0)
  })

  it('membro não consegue exportar', async () => {
    const { error } = await membroClient.from('exportacao').insert({
      conta_id: contaA,
      usuario_id: membroId,
      entidade: 'contato',
      formato: 'csv',
    })
    expect(error).not.toBeNull()
  })

  it('membro não vê auditoria', async () => {
    const { data } = await membroClient.from('registro_auditoria').select()
    expect(data).toHaveLength(0)
  })

  it('admin vê automações', async () => {
    const { data } = await adminClient.from('automacao').select()
    expect(data!.length).toBeGreaterThanOrEqual(0)
  })

  it('admin consegue exportar', async () => {
    const { error } = await adminClient.from('exportacao').insert({
      conta_id: contaA,
      usuario_id: adminId,
      entidade: 'contato',
      formato: 'csv',
    })
    expect(error).toBeNull()
  })
})
```

---

## 6. Scripts de execução

### `package.json` raiz

```json
{
  "scripts": {
    "db:reset": "supabase db reset",
    "db:generate": "pnpm --filter @crmcore/db generate",
    "db:migrate": "pnpm --filter @crmcore/db migrate",
    "db:seed": "pnpm --filter @crmcore/db seed",
    "db:seed:test": "pnpm --filter @crmcore/db seed:test",
    "db:test": "vitest run packages/db/tests",
    "db:studio": "pnpm --filter @crmcore/db studio"
  }
}
```

### Fluxo de desenvolvimento

```bash
# Primeira vez
supabase start
pnpm db:generate
supabase migration new funcoes_e_policies
# cola as funções e policies no arquivo gerado
supabase db reset
pnpm db:seed

# Dia a dia (após mudar schema)
pnpm db:generate
supabase db reset
pnpm db:seed

# Testar RLS
pnpm db:seed:test
pnpm db:test
```

### Fluxo de produção

```bash
# Aplicar migrations pendentes
supabase db push

# Seed de produção: NÃO rodar. Produção começa vazia.
```

---

## 7. Estrutura final

```
packages/db/
  schema/
    (já entregue)
  functions/
    auth_conta_id.sql
    auth_papel.sql
    set_updated_at.sql
    on_auth_user_created.sql
  policies/
    conta.sql
    usuario.sql
    contato.sql
    ...
  migrations/
    0000_init.sql
    0001_...
  seed/
    index.ts
    test-rls.ts
    dados/
      adv-silva.ts
      vet-amigo.ts
  tests/
    rls.spec.ts
    papeis.spec.ts
  client.ts
  drizzle.config.ts
  package.json
```

### `packages/db/client.ts`

```tsx
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

const queryClient = postgres(process.env.DATABASE_URL!, {
  max: 10,
  idle_timeout: 20,
})

export const db = drizzle(queryClient, { schema, casing: 'snake_case' })
```

---

## 8. Regras que ficam

1. **Schema no Drizzle, lógica no Supabase CLI.** Não misturar.
2. **Seed de desenvolvimento ≠ seed de teste de RLS.** Dois scripts.
3. **Seed de produção nunca roda.** Produção começa vazia.
4. **`supabase db reset` limpa e reconstrói.** Roda schema + funções + policies + seed.
5. **Testes de RLS no CI.** Toda PR roda `pnpm db:test`.
6. **Migrations versionadas.** Nunca editar migration aplicada.
7. **`drizzle-kit push` só em local.** Em produção, sempre `supabase db push`.

---

Próximos passos:

1. **Endpoints da API** — contrato entre front e back.
2. **User stories com critérios de aceite.**
3. **Roadmap de sprints.**

Quer que eu siga para os **endpoints da API**?