// Seed de produção da conta mestre ColaresJur (T8). Idempotente: pode rodar várias vezes.
//
//   COLARESJUR_DONO_EMAIL=... pnpm db:seed:colaresjur [--gerar-chave]
//
// Variáveis: DATABASE_URL, COLARESJUR_DONO_EMAIL (obrigatórias);
// COLARESJUR_INSTANCIA e COLARESJUR_NUMERO (opcionais, juntas: canal de WhatsApp).
// --gerar-chave cria a chave de API do n8n se a conta não tiver uma ativa e mostra o valor
// UMA vez. Guarde no cofre de credenciais do n8n; o banco só tem o hash.
import postgres from 'postgres'
import { ErroSeed, seedColaresJur } from './colaresjur/seed'

const { DATABASE_URL, COLARESJUR_DONO_EMAIL, COLARESJUR_INSTANCIA, COLARESJUR_NUMERO } = process.env

if (!DATABASE_URL || !COLARESJUR_DONO_EMAIL) {
  console.error('Defina DATABASE_URL e COLARESJUR_DONO_EMAIL.')
  process.exit(1)
}
if (Boolean(COLARESJUR_INSTANCIA) !== Boolean(COLARESJUR_NUMERO)) {
  console.error('COLARESJUR_INSTANCIA e COLARESJUR_NUMERO vão juntas.')
  process.exit(1)
}

const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} })

try {
  const r = await seedColaresJur(sql, {
    donoEmail: COLARESJUR_DONO_EMAIL,
    canal:
      COLARESJUR_INSTANCIA && COLARESJUR_NUMERO
        ? { instancia: COLARESJUR_INSTANCIA, numero: COLARESJUR_NUMERO }
        : undefined,
    gerarChave: process.argv.includes('--gerar-chave'),
  })
  console.log(`Conta ${r.contaId} (Bot ${r.botId})`)
  if (!r.mudancas.length) console.log('Nada a fazer: tudo em dia.')
  for (const m of r.mudancas) console.log(`  + ${m}`)
  if (r.chaveNova) {
    console.log('\nChave de API do n8n (aparece só agora):')
    console.log(r.chaveNova)
  }
} catch (e) {
  console.error(e instanceof ErroSeed ? e.message : e)
  process.exitCode = 1
} finally {
  await sql.end()
}
