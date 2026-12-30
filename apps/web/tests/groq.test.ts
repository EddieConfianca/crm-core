import { describe, expect, it } from 'vitest'
import { corpoExtracao, lerJsonDaResposta } from '@/lib/bot/groq'
import { lerConfigBot } from '@/lib/bot/config'

// IA da Deyzi (30/12): a Groq desligou o llama-3.3-70b-versatile; o padrão passou a ser o
// openai/gpt-oss-120b, que raciocina antes de responder e precisa de outro limite de tokens.

describe('pedido à Groq', () => {
  it('padrão é o gpt-oss-120b', () => {
    expect(lerConfigBot({}).groqModelo).toBe('openai/gpt-oss-120b')
  })

  it('gpt-oss: esforço baixo, sem devolver o raciocínio e limite que cabe raciocínio e JSON', () => {
    const c = corpoExtracao('openai/gpt-oss-120b', [])
    expect(c).toMatchObject({
      reasoning_effort: 'low',
      include_reasoning: false,
      max_completion_tokens: 1024,
    })
    expect(c).not.toHaveProperty('max_tokens')
    expect(c.response_format).toEqual({ type: 'json_object' })
  })

  it('modelo comum (GROQ_MODELO de outro tipo) segue com o limite curto', () => {
    const c = corpoExtracao('llama-3.1-8b-instant', [])
    expect(c).toMatchObject({ max_tokens: 60 })
    expect(c).not.toHaveProperty('reasoning_effort')
  })

  it('GROQ_MAX_TOKENS troca o limite (0 ou vazio = automático)', () => {
    expect(lerConfigBot({ GROQ_MAX_TOKENS: '2048' }).groqMaxTokens).toBe(2048)
    expect(lerConfigBot({ GROQ_MAX_TOKENS: 'abc' }).groqMaxTokens).toBe(0)
    expect(corpoExtracao('openai/gpt-oss-120b', [], 2048)).toMatchObject({
      max_completion_tokens: 2048,
    })
    expect(corpoExtracao('llama-3.1-8b-instant', [], 200)).toMatchObject({ max_tokens: 200 })
  })

  it('lê o JSON mesmo com texto ou cerca de código em volta', () => {
    expect(lerJsonDaResposta('{"valor":"sim"}')).toEqual({ valor: 'sim' })
    expect(lerJsonDaResposta('```json\n{"valor":"15/03/2025"}\n```')).toEqual({
      valor: '15/03/2025',
    })
    expect(() => lerJsonDaResposta('não sei')).toThrow()
  })
})
