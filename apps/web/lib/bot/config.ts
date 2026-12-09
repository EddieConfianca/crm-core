// Configuração do bot do WhatsApp, lida do ambiente (infra/local/.env pelo docker-compose).
// Nada daqui vai para o navegador.

export interface ConfigBot {
  /** BOT_ATIVO=true: o bot responde. false (padrão): só registra e mostra em Conversas. */
  botAtivo: boolean
  /** Segredo que a Evolution manda no webhook (gerado pelo setup.ps1). */
  segredo: string
  evolutionUrl: string
  evolutionChave: string
  /** Instância da Evolution que o bot atende (a do número do bot). */
  instancia: string
  /** Chave do Groq. Vazia: sem IA (só palavras-chave) e sem transcrição de áudio. */
  groqChave: string
  groqModelo: string
  groqModeloAudio: string
  /** Espera depois da última mensagem antes de responder, para juntar mensagens seguidas. */
  esperaMs: number
  /** Chave do pgcrypto para dado_sensivel (CPF, laudo). */
  chaveCifra: string
}

const verdade = (v: string | undefined) => /^(1|true|sim|s|yes|on)$/i.test((v ?? '').trim())

export function lerConfigBot(env: Record<string, string | undefined> = process.env): ConfigBot {
  const espera = Number(env.BOT_ESPERA_SEGUNDOS ?? '4')
  return {
    botAtivo: verdade(env.BOT_ATIVO),
    segredo: env.BOT_WEBHOOK_SEGREDO ?? '',
    evolutionUrl: (env.EVOLUTION_URL || 'http://evolution:8080').replace(/\/+$/, ''),
    evolutionChave: env.EVOLUTION_API_KEY ?? '',
    instancia: env.EVOLUTION_INSTANCIA || 'colaresjur',
    groqChave: env.GROQ_API_KEY ?? '',
    groqModelo: env.GROQ_MODELO || 'llama-3.3-70b-versatile',
    groqModeloAudio: env.GROQ_MODELO_AUDIO || 'whisper-large-v3-turbo',
    esperaMs: Number.isFinite(espera) && espera >= 0 ? Math.min(espera, 30) * 1000 : 4000,
    chaveCifra: env.DADOS_SENSIVEIS_CHAVE ?? '',
  }
}
