/**
 * Código só do jurídico (CLAUDE.md): triagem previdenciária da ColaresJur.
 *
 * Funções puras, sem I/O: quem fala com o WhatsApp, o banco e a IA é o app
 * (apps/web/lib/bot). Desfecho sempre pelo motor de regras (@crmcore/regras).
 */
export * from './agenda/horarios'
export * from './triagem/bot'
export * from './triagem/crm'
export * from './triagem/dialogo'
export * from './triagem/ia'
export * from './triagem/interpretar'
export * from './triagem/mensagens'
export * from './triagem/palavras-chave'
export * from './triagem/parametros'
export * from './triagem/passos'
