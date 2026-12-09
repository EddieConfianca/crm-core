/**
 * Apoio da IA (Groq) ao bot, só para EXTRAIR um valor de um texto livre que as
 * palavras-chave não resolveram (CLAUDE.md, regra 5: a IA nunca decide desfecho).
 *
 * O valor que a IA devolve vira texto simples ("sim", "15/03/2025", "1200") e passa de novo
 * pelos mesmos interpretadores do motor de diálogo. Se a IA errar o formato, o bot só
 * pergunta de novo, como faria sem ela.
 *
 * Funções puras: quem chama a API é o app (apps/web/lib/bot/groq.ts).
 */
import type { PerguntaAberta } from './dialogo'

export interface MensagemIa {
  role: 'system' | 'user'
  content: string
}

const SISTEMA = [
  'Você ajuda um robô de triagem de um escritório de advocacia previdenciária no WhatsApp.',
  'Sua única tarefa: ler a resposta da pessoa à pergunta e extrair UM valor, no formato pedido.',
  'Você não decide nada sobre o caso, não dá conselho e não conversa.',
  'Responda só com um objeto JSON, sem texto fora dele.',
  'Se a resposta não trouxer o valor com clareza, responda {"valor": null}.',
  'Se a pessoa disser que não sabe, responda {"valor": "nao_sei"}.',
].join('\n')

function formato(p: PerguntaAberta, hoje: string): string {
  const e = p.esperado
  switch (e.tipo) {
    case 'simNao':
      return 'Formato: {"valor": true} para sim, {"valor": false} para não.'
    case 'data':
      return `Formato: {"valor": "AAAA-MM-DD"}; se só houver mês e ano, {"valor": "AAAA-MM"}. Hoje é ${hoje}, para datas relativas como "mês passado".`
    case 'valor':
      return 'Formato: {"valor": 1200.50} — valor em reais por mês, número sem "R$". "Um salário mínimo" é 1621.'
    case 'inteiro':
      return `Formato: {"valor": 3} — número inteiro de ${e.min} a ${e.max}.`
    case 'escolha':
      return `Opções:\n${e.lista}\nFormato: {"valor": 2} — o número da opção que a pessoa quis dizer.`
    case 'dataOuEscolha':
      return `Pode ser uma data ou uma das opções:\n${e.lista}\nFormato: {"valor": "AAAA-MM-DD"} (ou "AAAA-MM") para data, ou {"opcao": 1} para opção. Hoje é ${hoje}.`
  }
}

/** Mensagens para o modelo: a pergunta que o bot fez, o formato e a resposta da pessoa. */
export function promptExtracao(p: PerguntaAberta, resposta: string, hoje: string): MensagemIa[] {
  return [
    { role: 'system', content: SISTEMA },
    {
      role: 'user',
      content: [
        `Pergunta do robô:\n${p.baloes.join('\n')}`,
        formato(p, hoje),
        `Resposta da pessoa:\n${resposta.slice(0, 1000)}`,
      ].join('\n\n'),
    },
  ]
}

const DATA = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/

function textoData(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const m = DATA.exec(v.trim())
  if (!m) return null
  return m[3] ? `${m[3]}/${m[2]}/${m[1]}` : `${m[2]}/${m[1]}`
}

function numeroDaOpcao(v: unknown, lista: string): string | null {
  const n = typeof v === 'string' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n)) return null
  const opcoes = lista.split('\n').filter((l) => /^\s*\d+\s*-/.test(l)).length
  return n >= 1 && n <= opcoes ? String(n) : null
}

/**
 * Texto que os interpretadores do motor entendem, a partir do JSON da IA.
 * `null` quando a IA não achou o valor ou respondeu fora do formato.
 */
export function textoDaExtracao(p: PerguntaAberta, json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const { valor, opcao } = json as { valor?: unknown; opcao?: unknown }
  if (valor === 'nao_sei') return 'não sei'
  const e = p.esperado
  switch (e.tipo) {
    case 'simNao':
      return valor === true ? 'sim' : valor === false ? 'não' : null
    case 'data':
      return textoData(valor)
    case 'valor': {
      const n = typeof valor === 'string' ? Number(valor.replace(',', '.')) : valor
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null
      return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')
    }
    case 'inteiro': {
      const n = typeof valor === 'string' ? Number(valor) : valor
      if (typeof n !== 'number' || !Number.isInteger(n) || n < e.min || n > e.max) return null
      return String(n)
    }
    case 'escolha':
      return numeroDaOpcao(valor, e.lista)
    case 'dataOuEscolha':
      return opcao !== undefined ? numeroDaOpcao(opcao, e.lista) : textoData(valor)
  }
}

/* ------------------------------ CPF na conversa ------------------------------ */

const CPF = /(?<!\d)(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})[-.\s]?(\d{2})(?!\d)/g

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n: number) => {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    const r = (s * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

/**
 * CLAUDE.md, regra 6: CPF não fica em texto aberto. Troca cada CPF válido do texto por
 * "[CPF]" e devolve os números para o app gravar cifrados em `dado_sensivel`.
 */
export function separarCpf(texto: string): { texto: string; cpfs: string[] } {
  const cpfs: string[] = []
  const limpo = texto.replace(CPF, (achado, a, b, c, d) => {
    const digitos = `${a}${b}${c}${d}`
    if (!cpfValido(digitos)) return achado
    cpfs.push(`${a}.${b}.${c}-${d}`)
    return '[CPF]'
  })
  return { texto: limpo, cpfs }
}
