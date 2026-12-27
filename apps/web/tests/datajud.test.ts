import { describe, expect, it, vi } from 'vitest'
import {
  aliasDoTribunal,
  buscarDatajud,
  dataDatajud,
  lerRespostaDatajud,
  siglaDoTribunal,
} from '@/lib/processos/datajud'
import { faseDoMovimento, linhaDeFases } from '@/lib/processos/fases'

// Resposta no formato da API pública do DataJud (Elasticsearch), com dados inventados.
function resposta(movimentos: unknown[], extra: Record<string, unknown> = {}) {
  return {
    hits: {
      total: { value: 1 },
      hits: [
        {
          _source: {
            numeroProcesso: '10098762220264013200',
            classe: { codigo: 436, nome: 'Procedimento do Juizado Especial Cível' },
            orgaoJulgador: { codigo: 1, nome: 'JEF Adjunto de Manaus' },
            assuntos: [{ codigo: 11946, nome: 'Benefício Assistencial (Art. 203,V CF/88)' }],
            dataAjuizamento: '20260904000000',
            dataHoraUltimaAtualizacao: '2026-12-18T10:00:00.000Z',
            movimentos,
            ...extra,
          },
        },
      ],
    },
  }
}

describe('tribunal pelo número', () => {
  it('estadual, federal, trabalho e eleitoral', () => {
    expect(aliasDoTribunal('0601234-11.2026.8.04.0001')).toBe('tjam')
    expect(aliasDoTribunal('10098762220264013200')).toBe('trf1')
    expect(aliasDoTribunal('0000100-10.2026.5.11.0001')).toBe('trt11')
    expect(aliasDoTribunal('0600001-10.2026.6.04.0001')).toBe('tre-am')
    expect(aliasDoTribunal('0700001-10.2026.8.07.0001')).toBe('tjdft')
    expect(siglaDoTribunal('10098762220264013200')).toBe('TRF1')
  })

  it('número curto ou tribunal desconhecido: null', () => {
    expect(aliasDoTribunal('123')).toBeNull()
    expect(aliasDoTribunal('0601234-11.2026.8.99.0001')).toBeNull()
    expect(aliasDoTribunal('0601234-11.2026.1.00.0001')).toBeNull()
  })
})

describe('lerRespostaDatajud', () => {
  it('lê metadados e movimentos, em ordem e sem repetidos', () => {
    const r = lerRespostaDatajud(
      resposta([
        { codigo: 22, nome: 'Sentença', dataHora: '2026-12-18T09:00:00.000Z' },
        {
          codigo: 26,
          nome: 'Distribuição',
          dataHora: '2026-09-04T08:00:00.000Z',
          complementosTabelados: [{ descricao: 'tipo_de_distribuicao', nome: 'sorteio' }],
        },
        { codigo: 22, nome: 'Sentença', dataHora: '2026-12-18T09:00:00.000Z' },
        { nome: '', dataHora: '2026-12-01T00:00:00Z' },
      ]),
    )
    expect(r).toMatchObject({
      classe: 'Procedimento do Juizado Especial Cível',
      orgao: 'JEF Adjunto de Manaus',
      assunto: 'Benefício Assistencial (Art. 203,V CF/88)',
      dataAjuizamento: '2026-09-04',
      atualizadoNaFonteEm: '2026-12-18T10:00:00.000Z',
    })
    expect(r!.movimentos.map((m) => m.nome)).toEqual(['Distribuição', 'Sentença'])
    expect(r!.movimentos[0]).toMatchObject({
      codigo: '26',
      complemento: 'tipo_de_distribuicao: sorteio',
    })
    expect(r!.movimentos[0]!.chave).toHaveLength(40)
  })

  it('sem resultado: null', () => {
    expect(lerRespostaDatajud({ hits: { hits: [] } })).toBeNull()
    expect(lerRespostaDatajud(null)).toBeNull()
  })

  it('datas no formato compacto do DataJud', () => {
    expect(dataDatajud('20260904153000')).toBe('2026-09-04T15:30:00Z')
    expect(dataDatajud('20260904')).toBe('2026-09-04T00:00:00Z')
    expect(dataDatajud('nada')).toBeNull()
  })
})

describe('buscarDatajud', () => {
  it('chama o endpoint do tribunal com a chave e o número', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(resposta([])), { status: 200 }))
    await buscarDatajud('1009876-22.2026.4.01.3200', 'CHAVE-TESTE', f as unknown as typeof fetch)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api-publica.datajud.cnj.jus.br/api_publica_trf1/_search')
    expect((init.headers as Record<string, string>).authorization).toBe('APIKey CHAVE-TESTE')
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: { match: { numeroProcesso: '10098762220264013200' } },
    })
  })

  it('erro HTTP e tribunal desconhecido viram exceção', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 401 }))
    await expect(
      buscarDatajud('10098762220264013200', 'x', f as unknown as typeof fetch),
    ).rejects.toThrow('DataJud respondeu 401')
    await expect(buscarDatajud('123', 'x', f as unknown as typeof fetch)).rejects.toThrow(
      'Tribunal não reconhecido',
    )
  })
})

describe('fases', () => {
  it('reconhece a fase pelo nome do movimento', () => {
    expect(faseDoMovimento('Distribuído por sorteio')).toBe('ajuizado')
    expect(faseDoMovimento('Expedição de citação')).toBe('citacao')
    expect(faseDoMovimento('Juntada de Laudo Pericial')).toBe('pericia')
    expect(faseDoMovimento('Julgado procedente o pedido')).toBe('sentenca')
    expect(faseDoMovimento('Transitado em julgado')).toBe('transito')
    expect(faseDoMovimento('Trânsito em julgado')).toBe('transito')
    expect(faseDoMovimento('Expedição de Requisição de Pequeno Valor')).toBe('pagamento')
    expect(faseDoMovimento('Arquivado definitivamente')).toBe('arquivado')
    expect(faseDoMovimento('Conclusos para decisão')).toBeNull()
  })

  it('monta a linha com a fase mais avançada e a data de cada uma', () => {
    const l = linhaDeFases([
      { dataHora: '2026-12-18T09:00:00Z', nome: 'Sentença' },
      { dataHora: '2026-09-04T08:00:00Z', nome: 'Distribuição' },
      { dataHora: '2026-11-14T08:00:00Z', nome: 'Realização de perícia' },
      { dataHora: '2026-12-20T08:00:00Z', nome: 'Conclusos para decisão' },
    ])
    expect(l.atual).toBe('sentenca')
    expect(l.fases.map((f) => [f.id, f.estado, f.data])).toEqual([
      ['ajuizado', 'feita', '2026-09-04'],
      ['citacao', 'feita', null],
      ['pericia', 'feita', '2026-11-14'],
      ['sentenca', 'atual', '2026-12-18'],
      ['transito', 'futura', null],
      ['pagamento', 'futura', null],
    ])
  })

  it('sem movimentos reconhecidos: nenhuma fase atual; arquivado só se aconteceu', () => {
    expect(linhaDeFases([]).atual).toBeNull()
    const l = linhaDeFases([
      { dataHora: '2027-03-01T00:00:00Z', nome: 'Arquivado definitivamente' },
    ])
    expect(l.atual).toBe('arquivado')
    expect(l.fases.at(-1)).toMatchObject({ id: 'arquivado', estado: 'atual' })
  })
})
