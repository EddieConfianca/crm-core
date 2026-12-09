import { describe, expect, it } from 'vitest'
import {
  conversar,
  iniciarDialogo,
  responderDialogo,
  type ConfigTriagem,
  type EstadoDialogo,
  type PassoDialogo,
  type TextosFim,
} from '../src/triagem/dialogo'
import { BPC, DESFECHO_BPC, LISTA, NAO_ENTENDI, OPCOES_FLUXO } from '../src/triagem/mensagens'

const CONFIG: ConfigTriagem = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-02',
}
const FIM: TextosFim = { encerrada: ['fim'], erro: ['erro'] }

/** Responde em sequência, passando o estado por JSON como o bot faz com o banco. */
function seguir(...textos: string[]): PassoDialogo {
  let p = iniciarDialogo(CONFIG)
  for (const t of textos) {
    const estado = JSON.parse(JSON.stringify(p.estado)) as EstadoDialogo
    p = responderDialogo(estado, t, CONFIG, FIM)
  }
  return p
}

describe('passo a passo (bot do WhatsApp)', () => {
  it('dá o mesmo resultado que a conversa inteira da demo', () => {
    const textos = ['autismo', 'sim', 'sim', '2', 'não', '1200', 'não', 'sim']
    const p = seguir(...textos)
    const c = conversar(
      textos.map((texto) => ({ texto, hora: '10:00' })),
      CONFIG,
      '09:59',
      FIM,
    )
    expect(p.leitura).toEqual(c.leitura)
    expect(p.estado.passo).toBe(c.passo)
    expect(p.estado.encerrada).toBe(true)
    expect(p.baloes).toEqual(DESFECHO_BPC.renda_dentro_do_limite_com_laudo)
  })

  it('começa no B0 esperando a escolha do assunto', () => {
    const p = iniciarDialogo(CONFIG)
    expect(p.pergunta).toMatchObject({
      passo: 'B0',
      esperado: { tipo: 'escolha', lista: OPCOES_FLUXO },
    })
    expect(p.estado).toMatchObject({ fluxo: null, falhas: 0, encerrada: false })
  })

  it('não muda o estado recebido', () => {
    const p = seguir('autismo')
    const antes = JSON.stringify(p.estado)
    responderDialogo(p.estado, 'sim', CONFIG, FIM)
    expect(JSON.stringify(p.estado)).toBe(antes)
  })

  it('resposta não entendida: entendeu = false, conta a falha e diz o que espera', () => {
    const p = seguir('autismo', 'hmm talvez')
    expect(p.entendeu).toBe(false)
    expect(p.estado.falhas).toBe(1)
    expect(p.baloes).toEqual(NAO_ENTENDI.simNao[0])
    expect(p.pergunta).toMatchObject({ passo: 'B1', esperado: { tipo: 'simNao' } })
    const depois = responderDialogo(p.estado, 'sim', CONFIG, FIM)
    expect(depois.entendeu).toBe(true)
    expect(depois.estado.falhas).toBe(0)
    expect(depois.baloes).toEqual(BPC.b1Pai)
  })

  it('o esperado acompanha a pergunta: valor, inteiro, escolha e data ou opção', () => {
    expect(seguir('autismo', 'sim', 'sim').pergunta?.esperado).toEqual({
      tipo: 'inteiro',
      min: 0,
      max: 20,
    })
    expect(seguir('autismo', 'sim', 'sim', '0', 'não').pergunta?.esperado).toEqual({
      tipo: 'valor',
    })
    expect(seguir('maternidade').pergunta?.esperado).toEqual({
      tipo: 'escolha',
      lista: LISTA.situacao,
    })
    expect(seguir('maternidade', '1', '20/05/2027', 'sim').pergunta?.esperado).toEqual({
      tipo: 'dataOuEscolha',
      lista: LISTA.demissao,
    })
  })

  it('depois do desfecho responde com o texto de encerrada e não tem pergunta', () => {
    const p = seguir('maternidade', '2', 'não')
    expect(p.estado.encerrada).toBe(true)
    const depois = responderDialogo(p.estado, 'oi?', CONFIG, FIM)
    expect(depois.baloes).toEqual(FIM.encerrada)
    expect(depois.pergunta).toBeNull()
    expect(depois.estado).toEqual(p.estado)
  })
})
