import { describe, expect, it } from 'vitest'
import { desfechoMaternidade, type RespostasMaternidade } from '../src/index'

/** Gestante com carteira, demitida em 10/03/2024. Só falta a data prevista do parto. */
const gestante = (r: Partial<RespostasMaternidade> = {}): RespostasMaternidade => ({
  situacao: 'gestante',
  jaTrabalhouCarteira: true,
  demissao: { tipo: 'data', data: '2024-03-10' },
  ...r,
})

/** Filho nascido, até 5 anos, mãe com carteira na gestação, demitida em 10/03/2024. */
const nascido = (r: Partial<RespostasMaternidade> = {}): RespostasMaternidade => ({
  situacao: 'nascido',
  filhoAte5Anos: true,
  trabalhavaCarteiraNaGestacao: true,
  demissao: { tipo: 'data', data: '2024-03-10' },
  ...r,
})

describe('desfechoMaternidade — M1', () => {
  it('sem resposta pergunta a situação', () => {
    expect(desfechoMaternidade({})).toEqual({ tipo: 'pergunta', campo: 'situacao' })
  })
})

describe('desfechoMaternidade — ramo gestante (M2 a M4)', () => {
  it('M2: pergunta a data prevista do parto', () => {
    expect(desfechoMaternidade({ situacao: 'gestante' })).toEqual({
      tipo: 'pergunta',
      campo: 'dataPrevistaParto',
    })
  })

  it('M3: pergunta se já trabalhou de carteira', () => {
    expect(desfechoMaternidade({ situacao: 'gestante', dataPrevistaParto: '2025-03-10' })).toEqual({
      tipo: 'pergunta',
      campo: 'jaTrabalhouCarteira',
    })
  })

  it('M3 = não: marcar reunião (pode ter direito pagando guia no INSS)', () => {
    expect(
      desfechoMaternidade({
        situacao: 'gestante',
        dataPrevistaParto: '2025-03-10',
        jaTrabalhouCarteira: false,
      }),
    ).toEqual({ tipo: 'desfecho', desfecho: 'marcar_reuniao', motivo: 'sem_carteira_guia_inss' })
  })

  it('M4: pergunta a data da última demissão', () => {
    expect(
      desfechoMaternidade({
        situacao: 'gestante',
        dataPrevistaParto: '2025-03-10',
        jaTrabalhouCarteira: true,
      }),
    ).toEqual({ tipo: 'pergunta', campo: 'demissao' })
  })

  it('M4 com data: segue para a análise PG usando a data prevista do parto', () => {
    // TODO(ponto 2): o roteiro diz "M4 → análise PG com a data prevista do parto"; confirmar.
    expect(desfechoMaternidade(gestante({ dataPrevistaParto: '2025-03-10' }))).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
    })
  })

  it('M4 com data e parto previsto fora do período de graça máximo: indefinido (ponto 10)', () => {
    expect(
      desfechoMaternidade(
        gestante({
          dataPrevistaParto: '2027-06-01',
          recebeuSeguroDesemprego: true,
          anosCarteira: 12,
        }),
      ),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'fora_do_periodo_de_graca',
      pontoEmAberto: 10,
    })
  })

  it('gestante ainda empregada (não foi demitida): indefinido, ponto 1', () => {
    // TODO(ponto 1): sugestão é mensagem orientativa (benefício pago pela empresa) e encerrar.
    expect(
      desfechoMaternidade(
        gestante({ dataPrevistaParto: '2025-03-10', demissao: { tipo: 'nao_demitida' } }),
      ),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'gestante_ainda_empregada',
      pontoEmAberto: 1,
    })
  })

  it.each([{ tipo: 'nao_informou' as const }, { tipo: 'avulso' as const }])(
    'gestante que não informa a data (%j): indefinido, ponto 2',
    (demissao) => {
      // TODO(ponto 2): o roteiro não diz o que fazer no M4 sem data de demissão.
      expect(desfechoMaternidade(gestante({ dataPrevistaParto: '2025-03-10', demissao }))).toEqual({
        tipo: 'desfecho',
        desfecho: 'indefinido',
        motivo: 'gestante_sem_data_demissao',
        pontoEmAberto: 2,
      })
    },
  )

  it.todo('ponto 1: gestante ainda empregada recebe mensagem orientativa e encerra')
  it.todo('ponto 2: confirmar que M4 segue para a análise PG com a data prevista do parto')
})

describe('desfechoMaternidade — ramo filho já nascido (M5 a M7)', () => {
  it('M5: pergunta se o filho tem até 5 anos', () => {
    expect(desfechoMaternidade({ situacao: 'nascido' })).toEqual({
      tipo: 'pergunta',
      campo: 'filhoAte5Anos',
    })
  })

  it('M5 = não: indefinido, ponto 5', () => {
    // TODO(ponto 5): sugestão é desqualificar filho com mais de 5 anos.
    expect(desfechoMaternidade({ situacao: 'nascido', filhoAte5Anos: false })).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'filho_acima_de_5_anos',
      pontoEmAberto: 5,
    })
  })

  it('M6: pergunta se trabalhava de carteira na gestação', () => {
    expect(desfechoMaternidade({ situacao: 'nascido', filhoAte5Anos: true })).toEqual({
      tipo: 'pergunta',
      campo: 'trabalhavaCarteiraNaGestacao',
    })
  })

  it('M6 = não: indefinido, ponto 4', () => {
    // TODO(ponto 4): sugestão é marcar reunião, como no M3 = não (MEI, contribuinte individual, rural).
    // TODO(ponto 3): demitida pouco antes de engravidar e ainda no período de graça cai aqui também.
    expect(
      desfechoMaternidade({
        situacao: 'nascido',
        filhoAte5Anos: true,
        trabalhavaCarteiraNaGestacao: false,
      }),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'sem_carteira_na_gestacao',
      pontoEmAberto: 4,
    })
  })

  it('M7: pergunta a data da demissão', () => {
    expect(
      desfechoMaternidade({
        situacao: 'nascido',
        filhoAte5Anos: true,
        trabalhavaCarteiraNaGestacao: true,
      }),
    ).toEqual({ tipo: 'pergunta', campo: 'demissao' })
  })

  it('M7 com data: pergunta a data do nascimento (fato gerador; o roteiro não pergunta)', () => {
    // TODO(lacuna nova): o roteiro compara com a data do nascimento, mas nenhum passo a coleta.
    expect(desfechoMaternidade(nascido())).toEqual({ tipo: 'pergunta', campo: 'dataNascimento' })
  })

  it('M7 = não informou: desqualificado', () => {
    expect(desfechoMaternidade(nascido({ demissao: { tipo: 'nao_informou' } }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'demissao_nao_informada',
    })
  })

  it('M7 = avulso: desqualificado, com motivo "trabalho sem registro"', () => {
    // TODO(ponto 6): o texto do bot deve dizer "trabalho sem registro", não "avulso".
    expect(desfechoMaternidade(nascido({ demissao: { tipo: 'avulso' } }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'trabalho_sem_registro',
    })
  })

  it('M7 = ainda não foi demitida: desqualificado, com motivo próprio', () => {
    // TODO(ponto 7): a mensagem explica que o benefício é pago pela empresa, sem "você não tem direito".
    expect(desfechoMaternidade(nascido({ demissao: { tipo: 'nao_demitida' } }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'ainda_empregada',
    })
  })

  it.todo('ponto 3: ramo nascido usa "já trabalhou de carteira? data da última demissão?"')
  it.todo('ponto 4: M6 = não marca reunião')
  it.todo('ponto 5: M5 = não desqualifica')
  it.todo('lacuna nova: incluir no roteiro a pergunta da data do nascimento')
})

describe('desfechoMaternidade — análise PG', () => {
  it('até 12 meses (+ prazo até o dia 15 do 2º mês): marcar reunião sem perguntas extras', () => {
    expect(desfechoMaternidade(nascido({ dataNascimento: '2025-05-15' }))).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      periodoDeGraca: { meses: 12, dataPerda: '2025-05-16', mantemQualidade: true },
    })
  })

  it('passou da faixa de 12: pergunta seguro-desemprego', () => {
    expect(desfechoMaternidade(nascido({ dataNascimento: '2025-05-16' }))).toEqual({
      tipo: 'pergunta',
      campo: 'recebeuSeguroDesemprego',
    })
  })

  it('faixa de 24 com seguro-desemprego: marcar reunião sem perguntar anos de carteira', () => {
    expect(
      desfechoMaternidade(nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: true })),
    ).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      periodoDeGraca: { meses: 24 },
    })
  })

  it('faixa de 24 sem seguro-desemprego: pergunta anos de carteira', () => {
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false }),
      ),
    ).toEqual({ tipo: 'pergunta', campo: 'anosCarteira' })
  })

  it('faixa de 24 sem seguro e com 10 anos de carteira: marcar reunião', () => {
    // Ponto 9: o bot pergunta "10 anos ou mais"; o advogado confirma as 120 contribuições no CNIS.
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false, anosCarteira: 10 }),
      ),
    ).toMatchObject({ tipo: 'desfecho', desfecho: 'marcar_reuniao', periodoDeGraca: { meses: 24 } })
  })

  it('faixa de 24 sem seguro e com 9 anos de carteira: indefinido, ponto 10', () => {
    // TODO(ponto 10): sugestão é desqualificar.
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false, anosCarteira: 9 }),
      ),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'fora_do_periodo_de_graca',
      pontoEmAberto: 10,
    })
  })

  it('faixa de 24: dia 16 com seguro já não basta, pergunta anos de carteira', () => {
    expect(
      desfechoMaternidade(nascido({ dataNascimento: '2026-05-16', recebeuSeguroDesemprego: true })),
    ).toEqual({ tipo: 'pergunta', campo: 'anosCarteira' })
  })

  it('faixa de 36 com seguro e 10 anos: marcar reunião', () => {
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: true, anosCarteira: 10 }),
      ),
    ).toMatchObject({ tipo: 'desfecho', desfecho: 'marcar_reuniao', periodoDeGraca: { meses: 36 } })
  })

  it('faixa de 36 sem seguro: indefinido, ponto 10 (não chega a perguntar anos)', () => {
    // TODO(ponto 10). Sem seguro o máximo é 24 meses; anos de carteira não mudam o desfecho.
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: false }),
      ),
    ).toMatchObject({ desfecho: 'indefinido', pontoEmAberto: 10 })
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: false, anosCarteira: 30 }),
      ),
    ).toMatchObject({ desfecho: 'indefinido', pontoEmAberto: 10 })
  })

  it('faixa de 36 com seguro e 9 anos: indefinido, ponto 10', () => {
    expect(
      desfechoMaternidade(
        nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: true, anosCarteira: 9 }),
      ),
    ).toMatchObject({ desfecho: 'indefinido', pontoEmAberto: 10 })
  })

  it('além de 36 meses: indefinido sem perguntas extras (nenhuma resposta salvaria)', () => {
    // TODO(ponto 10)
    expect(desfechoMaternidade(nascido({ dataNascimento: '2027-05-16' }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'fora_do_periodo_de_graca',
      pontoEmAberto: 10,
    })
  })

  it('nascimento antes da demissão: indefinido (lacuna nova, empregada no fato gerador)', () => {
    // TODO(lacuna nova): demissão posterior ao nascimento; benefício pode ser pago pela empresa.
    expect(desfechoMaternidade(nascido({ dataNascimento: '2024-01-05' }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'indefinido',
      motivo: 'demissao_apos_fato_gerador',
      pontoEmAberto: 'demissao_apos_fato_gerador',
    })
  })

  it.todo('ponto 10: fora do período de graça desqualifica')
  it.todo('lacuna nova: definir desfecho para demissão posterior ao fato gerador')
})
