// Roda uma vez quando o servidor do Next sobe. A checagem do runtime precisa ser um `if` direto
// em volta do import (padrão da documentação do Next): assim o build do runtime edge descarta o
// import e não tenta empacotar módulos do Node (node:crypto) que o agendador usa.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./instrumentation-node')
  }
}
