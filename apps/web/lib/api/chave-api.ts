import { createHash, randomBytes } from 'node:crypto'

// Chave de API de integração: `crm_` + 43 caracteres base64url (32 bytes aleatórios).
// O banco guarda só o prefixo (8 primeiros caracteres, para identificar na tela) e o
// sha256 da chave completa. O valor aparece uma única vez, na criação.
export const PREFIXO_CHAVE = 'crm_'
const FORMATO = /^crm_[A-Za-z0-9_-]{43}$/

export function gerarChaveApi(): { chave: string; prefixo: string; hash: string } {
  const chave = PREFIXO_CHAVE + randomBytes(32).toString('base64url')
  return { chave, prefixo: prefixoDaChave(chave), hash: hashDaChave(chave) }
}

export const prefixoDaChave = (chave: string) => chave.slice(0, 8)

export const hashDaChave = (chave: string) => createHash('sha256').update(chave).digest('hex')

export const formatoValido = (chave: string) => FORMATO.test(chave)
