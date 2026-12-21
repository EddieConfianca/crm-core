import { describe, expect, it } from 'vitest'
import * as M from '../src/triagem/mensagens'

/** Todos os textos do arquivo, achatados (funções chamadas com um nome de exemplo). */
function todos(): string[] {
  const saida: string[] = []
  const visitar = (v: unknown) => {
    if (typeof v === 'string') saida.push(v)
    else if (typeof v === 'function') visitar((v as (x: string) => unknown)('Exemplo'))
    else if (Array.isArray(v)) v.forEach(visitar)
    else if (v && typeof v === 'object') Object.values(v).forEach(visitar)
  }
  Object.values(M).forEach(visitar)
  return saida
}

describe('textos aprovados em 09/12', () => {
  it('abertura da Deyzi (revista em 21/12): um balão, pergunta aberta, aviso LGPD curto', () => {
    expect(M.inicio('Colares Assessoria Jurídica')).toEqual([
      'Oi! Sou a Deyzi, da Colares Assessoria Jurídica 😊 Posso te ajudar com salário-maternidade, BPC para criança autista ou aposentadoria. Qual desses é o seu caso?\n\n🔒 Seus dados ficam em sigilo (LGPD).',
    ])
    expect(M.inicio('Colares Assessoria Jurídica', 'Maria')[0]).toMatch(/^Oi, Maria! Sou a Deyzi/)
    expect(M.WHATSAPP.pedirNome('Colares Assessoria Jurídica')).toEqual([
      'Oi! Sou a Deyzi, da Colares Assessoria Jurídica 😊 Como posso te chamar?',
    ])
    expect(M.VERSAO_AVISO_LGPD).toBe('2026-12-21.1')
  })

  it('a Deyzi agradece no feminino e não há referências religiosas', () => {
    const textos = todos()
    expect(textos.length).toBeGreaterThan(50)
    for (const t of textos) {
      expect(t).not.toMatch(/obrigado/i)
      expect(t).not.toMatch(/b[êe]n[çc][ãa]o|deus|aben[çc]o|am[ée]m|gra[çc]as a/i)
    }
    expect(M.MATERNIDADE.dataPrevistaParto[0]).toMatch(/^Que notícia boa!/)
  })

  it('BPC sem laudo termina combinando o retorno em 2 meses', () => {
    expect(M.DESFECHO_BPC.sem_laudo.at(-1)).toBe(
      'Daqui a uns 2 meses a gente volta a falar com você para seguir com o pedido, já com o laudo em mãos, combinado?',
    )
  })

  it('textos novos do WhatsApp', () => {
    expect(M.WHATSAPP.audioNaoEntendido).toEqual([
      'Não consegui ouvir bem o seu áudio. Pode mandar de novo ou escrever?',
    ])
    expect(M.WHATSAPP.midiaRecebida).toEqual([
      'Recebi o arquivo, obrigada! A equipe vai olhar depois. Agora me responde a pergunta, por favor.',
    ])
    expect(M.WHATSAPP.depoisDoDesfecho).toEqual([
      'Recebi sua mensagem! Uma pessoa da equipe vai te responder aqui assim que puder.',
    ])
    expect(M.WHATSAPP.erroInterno).toEqual([
      'Tive um probleminha aqui. Uma pessoa da equipe vai continuar com você em breve.',
    ])
  })
})
