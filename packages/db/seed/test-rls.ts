// Seed de teste de RLS (docs/core/migrations-e-seed.md, seção 5): duas contas isoladas,
// criadas pelo signup real (o trigger cria conta, dono, pipeline e captura).
// Os testes automáticos (pnpm db:test) não dependem deste seed: criam as próprias fixtures.
// Ele serve para conferir o isolamento à mão, logando no app com os dois usuários.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceRoleKey) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ver `supabase status`).')
  process.exit(1)
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const contas = [
  { email: 'rls-conta-a@teste.com', empresa: 'RLS Conta A', nome: 'Usuário A' },
  { email: 'rls-conta-b@teste.com', empresa: 'RLS Conta B', nome: 'Usuário B' },
]

async function seedTestRls() {
  console.log('Seed de teste de RLS...')

  for (const c of contas) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: c.email,
      password: 'senha123456',
      email_confirm: true,
      user_metadata: { nome: c.nome, nome_empresa: c.empresa },
    })
    if (error) {
      if (error.code === 'email_exists') {
        console.log(`  ${c.empresa}: já existe`)
        continue
      }
      throw error
    }
    console.log(`  ${c.empresa}: ${data.user.id}`)
  }

  console.log('Seed de RLS pronto.')
}

seedTestRls().catch((erro) => {
  console.error(erro)
  process.exitCode = 1
})
