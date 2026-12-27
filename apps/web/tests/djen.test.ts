import { describe, expect, it, vi } from 'vitest'
import {
  buscarDjen,
  chaveDaPublicacao,
  dataIso,
  lerItemDjen,
  lerRespostaDjen,
  periodoDaBusca,
  textoLimpo,
  urlDjen,
} from '@/lib/processos/djen'

// Item no formato da resposta real do DJEN (campos conferidos em 27/12/2026), com dados
// inventados: nenhum processo, parte ou texto real.
function item(extra: Record<string, unknown> = {}) {
  return {
    id: 501,
    data_disponibilizacao: '2026-12-22',
    siglaTribunal: 'TJAM',
    tipoComunicacao: 'Intimação',
    nomeOrgao: '1ª Vara Cível de Exemplo',
    idOrgao: 77,
    texto: '<p>Fica a parte <b>intimada</b>&nbsp;do despacho.</p><p>Prazo: 15 dias.</p>',
    numero_processo: '00012345620268040001',
    meio: 'D',
    link: 'https://comunica.pje.jus.br/exemplo',
    tipoDocumento: 'Despacho',
    nomeClasse: 'Procedimento Comum Cível',
    codigoClasse: '7',
    numeroComunicacao: 9,
    ativo: true,
    hash: 'abc123',
    status: 'P',
    motivo_cancelamento: null,
    data_cancelamento: null,
    datadisponibilizacao: '22/12/2026',
    meiocompleto: 'Diário de Justiça Eletrônico Nacional',
    numeroprocessocommascara: '0001234-56.2026.8.04.0001',
    destinatarios: [],
    destinatarioadvogados: [],
    ...extra,
  }
}

describe('textoLimpo e dataIso', () => {
  it('tira HTML, entidades e espaços sobrando', () => {
    expect(textoLimpo(item().texto)).toBe('Fica a parte intimada do despacho.\nPrazo: 15 dias.')
    expect(textoLimpo('a&amp;b&#39;c<br/>d')).toBe("a&b'c\nd")
  })

  it('aceita data ISO e brasileira', () => {
    expect(dataIso('2026-12-22T00:00:00')).toBe('2026-12-22')
    expect(dataIso('22/12/2026')).toBe('2026-12-22')
    expect(dataIso('ontem')).toBeNull()
  })
})

describe('lerItemDjen', () => {
  it('converte para o formato único', () => {
    expect(lerItemDjen(item())).toMatchObject({
      fonte: 'djen',
      idExterno: 'abc123',
      disponibilizadaEm: '2026-12-22',
      numeroProcesso: '00012345620268040001',
      tribunal: 'TJAM',
      orgao: '1ª Vara Cível de Exemplo',
      tipoComunicacao: 'Intimação',
      tipoDocumento: 'Despacho',
      classe: 'Procedimento Comum Cível',
      meio: 'Diário de Justiça Eletrônico Nacional',
      link: 'https://comunica.pje.jus.br/exemplo',
      texto: 'Fica a parte intimada do despacho.\nPrazo: 15 dias.',
    })
  })

  it('usa o número com máscara e a data brasileira quando faltam os outros', () => {
    const p = lerItemDjen(item({ numero_processo: null, data_disponibilizacao: null }))
    expect(p).toMatchObject({
      numeroProcesso: '00012345620268040001',
      disponibilizadaEm: '2026-12-22',
    })
  })

  it('ignora cancelada, inativa e sem texto; número inválido fica nulo; link só http', () => {
    expect(lerItemDjen(item({ data_cancelamento: '2026-12-23' }))).toBeNull()
    expect(lerItemDjen(item({ ativo: false }))).toBeNull()
    expect(lerItemDjen(item({ texto: '<p> </p>' }))).toBeNull()
    const p = lerItemDjen(
      item({ numero_processo: '123', numeroprocessocommascara: null, link: 'javascript:x' }),
    )
    expect(p).toMatchObject({ numeroProcesso: null, link: null })
  })
})

describe('chave', () => {
  it('mesma publicação com HTML, acento ou espaço diferente dá a mesma chave', () => {
    const a = chaveDaPublicacao('1', '2026-12-22', 'Fica a parte INTIMADA do despacho.')
    const b = chaveDaPublicacao('1', '2026-12-22', 'fica  a parte intimada do despacho')
    const c = chaveDaPublicacao('1', '2026-12-23', 'fica a parte intimada do despacho')
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a).toHaveLength(40)
  })

  it('a resposta não traz duas vezes a mesma publicação', () => {
    const r = lerRespostaDjen({
      count: 3,
      items: [item(), item({ id: 502 }), item({ ativo: false })],
    })
    expect(r.total).toBe(3)
    expect(r.itens).toHaveLength(1)
  })
})

describe('período e URL', () => {
  it('primeira busca: 30 dias; depois, 3 dias antes da última', () => {
    expect(periodoDaBusca(null, '2026-12-27')).toEqual({ inicio: '2026-11-27', fim: '2026-12-27' })
    expect(periodoDaBusca('2026-12-27T10:00:00Z', '2026-12-27')).toEqual({
      inicio: '2026-12-24',
      fim: '2026-12-27',
    })
  })

  it('monta a URL por OAB', () => {
    const u = new URL(
      urlDjen({ oab: '10728', uf: 'AM', inicio: '2026-12-01', fim: '2026-12-27', pagina: 2 }),
    )
    expect(u.origin + u.pathname).toBe('https://comunicaapi.pje.jus.br/api/v1/comunicacao')
    expect(Object.fromEntries(u.searchParams)).toEqual({
      numeroOab: '10728',
      ufOab: 'AM',
      dataDisponibilizacaoInicio: '2026-12-01',
      dataDisponibilizacaoFim: '2026-12-27',
      pagina: '2',
      itensPorPagina: '100',
    })
  })
})

describe('buscarDjen', () => {
  const resposta = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } })
  const P = { oab: '10728', uf: 'AM', inicio: '2026-12-01', fim: '2026-12-27' }

  it('para quando a página vem menor que o tamanho da página', async () => {
    const f = vi.fn(async () => resposta({ count: 2, items: [item(), item({ texto: 'Outro' })] }))
    const r = await buscarDjen(P, f as unknown as typeof fetch)
    expect(r).toHaveLength(2)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('segue as páginas até juntar o total', async () => {
    const pagina = (n: number) =>
      Array.from({ length: 100 }, (_, i) => item({ id: n * 100 + i, texto: `T ${n}-${i}` }))
    const f = vi
      .fn()
      .mockResolvedValueOnce(resposta({ count: 150, items: pagina(0) }))
      .mockResolvedValueOnce(resposta({ count: 150, items: pagina(1).slice(0, 50) }))
    const r = await buscarDjen(P, f as unknown as typeof fetch)
    expect(r).toHaveLength(150)
    expect(f).toHaveBeenCalledTimes(2)
    expect(String(f.mock.calls[1]![0])).toContain('pagina=2')
  })

  it('erro HTTP vira exceção curta', async () => {
    const f = vi.fn(async () => resposta({ message: 'x' }, 429))
    await expect(buscarDjen(P, f as unknown as typeof fetch)).rejects.toThrow('DJEN respondeu 429')
  })
})

describe('formatação', () => {
  it('número CNJ com máscara', async () => {
    const { numeroCnj } = await import('@/lib/processos/formato')
    expect(numeroCnj('00012345620268040001')).toBe('0001234-56.2026.8.04.0001')
    expect(numeroCnj('123')).toBe('123')
    expect(numeroCnj(null)).toBe('')
  })

  it('dia da publicação e data brasileira', async () => {
    const { dataBr, diaDaPublicacao, trecho } = await import('@/lib/processos/formato')
    expect(diaDaPublicacao('2026-12-27', '2026-12-27')).toBe('hoje')
    expect(diaDaPublicacao('2026-12-26', '2026-12-27')).toBe('ontem')
    expect(diaDaPublicacao('2026-12-23', '2026-12-27')).toBe('qua')
    expect(diaDaPublicacao('2026-12-01', '2026-12-27')).toBe('01/12')
    expect(dataBr('2026-12-27')).toBe('27/12/2026')
    expect(trecho('a  b\nc', 4)).toBe('a b…')
    expect(trecho('PROCESSO: 0001 — CLASSE: X.\n\nDESPACHO: Fica intimada.')).toBe(
      'DESPACHO: Fica intimada.',
    )
    expect(trecho('Processo sem cabeçalho')).toBe('Processo sem cabeçalho')
  })
})
