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
  /** Limite de tokens da resposta da IA; 0 = automático (60 em modelo comum, 1024 nos que raciocinam). */
  groqMaxTokens: number
  groqModeloAudio: string
  /** Espera depois da última mensagem antes de responder, para juntar mensagens seguidas. */
  esperaMs: number
  /** Chave do pgcrypto para dado_sensivel (CPF, laudo). */
  chaveCifra: string
  /** Instagram e Facebook (Messenger): app da Meta no portfólio do próprio cliente. */
  meta: ConfigMeta
  /** Domínio público do CRM (DOMINIO_CRM), para o link da conversa no evento da agenda. */
  dominioCrm: string
}

export interface ConfigMeta {
  /** Segredo do app: confere a assinatura (X-Hub-Signature-256) de cada webhook. */
  segredoApp: string
  /** Token que o servidor responde na verificação do webhook (hub.verify_token). */
  tokenVerificacao: string
  /** Token de acesso da Página (vale para o Messenger e para o Instagram ligado a ela). */
  tokenPagina: string
  paginaId: string
  /** Conta profissional do Instagram ligada à Página (vazio: sem Instagram). */
  instagramId: string
  versaoGraph: string
}

/** Instagram/Facebook ligados: tem segredo, token e Página. */
export const metaConfigurada = (m: ConfigMeta) =>
  Boolean(m.segredoApp && m.tokenVerificacao && m.tokenPagina && m.paginaId)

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
    groqModelo: env.GROQ_MODELO || 'openai/gpt-oss-120b',
    groqMaxTokens: Math.max(0, Math.min(8192, Number.parseInt(env.GROQ_MAX_TOKENS ?? '', 10) || 0)),
    groqModeloAudio: env.GROQ_MODELO_AUDIO || 'whisper-large-v3-turbo',
    esperaMs: Number.isFinite(espera) && espera >= 0 ? Math.min(espera, 30) * 1000 : 4000,
    chaveCifra: env.DADOS_SENSIVEIS_CHAVE ?? '',
    dominioCrm: (env.DOMINIO_CRM ?? '')
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/+$/, ''),
    meta: {
      segredoApp: env.META_APP_SECRET ?? '',
      tokenVerificacao: env.META_VERIFY_TOKEN ?? '',
      tokenPagina: env.META_PAGE_TOKEN ?? '',
      paginaId: env.META_PAGE_ID ?? '',
      instagramId: env.META_INSTAGRAM_ID ?? '',
      versaoGraph: env.META_GRAPH_VERSION || 'v24.0',
    },
  }
}
