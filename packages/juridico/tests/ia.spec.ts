import { describe, expect, it } from 'vitest'
import { iniciarDialogo, responderDialogo, type PerguntaAberta } from '../src/triagem/dialogo'
import { promptExtracao, separarCpf, textoDaExtracao } from '../src/triagem/ia'
import { LISTA, OPCOES_FLUXO } from '../src/triagem/mensagens'

const pergunta = (esperado: PerguntaAberta['esperado']): PerguntaAberta => ({
  passo: 'X',
  baloes: ['Pergunta?'],
  esperado,
})

describe('textoDaExtracao', () => {
  it.each([
    [{ tipo: 'simNao' } as const, { valor: true }, 'sim'],
    [{ tipo: 'simNao' } as const, { valor: false }, 'não'],
    [{ tipo: 'simNao' } as const, { valor: 'nao_sei' }, 'não sei'],
    [{ tipo: 'simNao' } as const, { valor: 'talvez' }, null],
    [{ tipo: 'data' } as const, { valor: '2025-03-15' }, '15/03/2025'],
    [{ tipo: 'data' } as const, { valor: '2025-03' }, '03/2025'],
    [{ tipo: 'data' } as const, { valor: 'ontem' }, null],
    [{ tipo: 'valor' } as const, { valor: 1200 }, '1200'],
    [{ tipo: 'valor' } as const, { valor: 850.5 }, '850,50'],
    [{ tipo: 'valor' } as const, { valor: -3 }, null],
    [{ tipo: 'inteiro', min: 0, max: 9 } as const, { valor: 4 }, '4'],
    [{ tipo: 'inteiro', min: 0, max: 9 } as const, { valor: 12 }, null],
    [{ tipo: 'escolha', lista: LISTA.situacao } as const, { valor: 2 }, '2'],
    [{ tipo: 'escolha', lista: LISTA.situacao } as const, { valor: 3 }, null],
    [{ tipo: 'dataOuEscolha', lista: LISTA.demissao } as const, { opcao: 1 }, '1'],
    [
      { tipo: 'dataOuEscolha', lista: LISTA.demissao } as const,
      { valor: '2025-01-10' },
      '10/01/2025',
    ],
    [{ tipo: 'simNao' } as const, null, null],
    [{ tipo: 'simNao' } as const, { valor: null }, null],
  ])('%j + %j → %s', (esperado, json, texto) => {
    expect(textoDaExtracao(pergunta(esperado), json)).toBe(texto)
  })

  it('o texto extraído é aceito pelo motor de diálogo', () => {
    const config = { nomeEscritorio: 'X', salarioMinimo: 162_100, hoje: '2026-12-02' }
    const fim = { encerrada: [], erro: [] }
    const inicio = iniciarDialogo(config)
    const p = responderDialogo(inicio.estado, 'é sobre a minha gestação', config, fim)
    expect(p.pergunta?.esperado).toEqual({ tipo: 'escolha', lista: LISTA.situacao })
    const naoEntendeu = responderDialogo(p.estado, 'ainda tá na barriga', config, fim)
    expect(naoEntendeu.entendeu).toBe(false)
    const texto = textoDaExtracao(p.pergunta!, { valor: 1 })!
    const r = responderDialogo(p.estado, texto, config, fim)
    expect(r.entendeu).toBe(true)
    expect(r.leitura?.respostas).toMatchObject({ situacao: 'gestante' })
  })
})

describe('promptExtracao', () => {
  it('leva a pergunta, o formato, a data de hoje e a resposta; corta resposta longa', () => {
    const p = pergunta({ tipo: 'escolha', lista: OPCOES_FLUXO })
    const [sistema, usuario] = promptExtracao(p, 'x'.repeat(5000), '2026-12-09')
    expect(sistema!.content).toContain('não decide')
    expect(usuario!.content).toContain('Pergunta?')
    expect(usuario!.content).toContain(OPCOES_FLUXO)
    expect(usuario!.content.length).toBeLessThan(1500)
    const [, data] = promptExtracao(pergunta({ tipo: 'data' }), 'mês passado', '2026-12-09')
    expect(data!.content).toContain('2026-12-09')
  })
})

describe('separarCpf', () => {
  // CPF de exemplo (não pertence a ninguém): 111.444.777-35.
  it('troca CPF válido por [CPF], com ou sem pontuação', () => {
    expect(separarCpf('meu cpf é 111.444.777-35 ok')).toEqual({
      texto: 'meu cpf é [CPF] ok',
      cpfs: ['111.444.777-35'],
    })
    expect(separarCpf('11144477735').cpfs).toEqual(['111.444.777-35'])
  })

  it('deixa números que não são CPF: valor, data, telefone, CPF com dígito errado', () => {
    for (const t of ['1200', '15/03/2025', '(96) 99123-4567', '111.444.777-36', '000.000.000-00']) {
      expect(separarCpf(t)).toEqual({ texto: t, cpfs: [] })
    }
  })
})
