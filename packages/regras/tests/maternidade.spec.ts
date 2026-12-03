import { describe, expect, it } from 'vitest'
import { desfechoMaternidade, estimarDataParto, type RespostasMaternidade } from '../src/index'

/** "Hoje" sempre por parâmetro; o motor nunca lê o relógio. */
const PARAMS = { hoje: '2024-09-01' }

const m = (r: RespostasMaternidade) => desfechoMaternidade(r, PARAMS)

/** Gestante com carteira, demitida em 10/03/2024. Só falta a data prevista do parto. */
const gestante = (r: Partial<RespostasMaternidade> = {}): RespostasMaternidade => ({
  situacao: 'gestante',
  jaTrabalhouCarteira: true,
  demissao: { tipo: 'data', data: '2024-03-10' },
  ...r,
})

/** Filho nascido, até 5 anos, mãe com carteira, demitida em 10/03/2024. Só falta o nascimento. */
const nascido = (r: Partial<RespostasMaternidade> = {}): RespostasMaternidade => ({
  situacao: 'nascido',
  filhoAte5Anos: true,
  jaTrabalhouCarteira: true,
  demissao: { tipo: 'data', data: '2024-03-10' },
  ...r,
})

describe('desfechoMaternidade — M1', () => {
  it('sem resposta pergunta a situação', () => {
    expect(m({})).toEqual({ tipo: 'pergunta', campo: 'situacao' })
  })

  it('rejeita "hoje" inválido', () => {
    expect(() => desfechoMaternidade({}, { hoje: '2024-02-30' })).toThrow(RangeError)
  })
})

describe('desfechoMaternidade — ramo gestante (M2 a M4)', () => {
  it('M2: pergunta a data prevista do parto', () => {
    expect(m({ situacao: 'gestante' })).toEqual({ tipo: 'pergunta', campo: 'dataPrevistaParto' })
  })

  it('M3: pergunta se já trabalhou de carteira', () => {
    expect(m({ situacao: 'gestante', dataPrevistaParto: '2025-03-10' })).toEqual({
      tipo: 'pergunta',
      campo: 'jaTrabalhouCarteira',
    })
  })

  it('M3 = não: marcar reunião (pode ter direito pagando guia no INSS)', () => {
    expect(
      m({ situacao: 'gestante', dataPrevistaParto: '2025-03-10', jaTrabalhouCarteira: false }),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'sem_carteira_guia_inss',
      tags: [],
    })
  })

  it('M4: pergunta a data da última demissão', () => {
    expect(
      m({ situacao: 'gestante', dataPrevistaParto: '2025-03-10', jaTrabalhouCarteira: true }),
    ).toEqual({ tipo: 'pergunta', campo: 'demissao' })
  })

  it('M4 com data: segue para a análise PG com a data prevista do parto (ponto 2)', () => {
    expect(m(gestante({ dataPrevistaParto: '2025-03-10' }))).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: [],
      periodoDeGraca: { meses: 12 },
    })
  })

  it('M4 = ainda empregada: orientar a empresa (ponto 1)', () => {
    expect(
      m(gestante({ dataPrevistaParto: '2025-03-10', demissao: { tipo: 'nao_demitida' } })),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'orientar_empresa',
      motivo: 'gestante_ainda_empregada',
      tags: [],
    })
  })

  it.each([{ tipo: 'nao_informou' as const }, { tipo: 'avulso' as const }])(
    'M4 sem data (%j): encaminhar a humano (ponto 2)',
    (demissao) => {
      expect(m(gestante({ dataPrevistaParto: '2025-03-10', demissao }))).toEqual({
        tipo: 'desfecho',
        desfecho: 'encaminhar_humano',
        motivo: 'gestante_sem_data_demissao',
        tags: [],
      })
    },
  )
})

describe('desfechoMaternidade — M2a: não sabe a data prevista do parto (ponto 2)', () => {
  it('M2 = não sabe: pergunta os meses de gestação', () => {
    expect(m({ situacao: 'gestante', dataPrevistaParto: 'nao_sabe' })).toEqual({
      tipo: 'pergunta',
      campo: 'mesesGestacao',
    })
  })

  it('com a estimativa, pergunta M3 normalmente', () => {
    expect(m({ situacao: 'gestante', dataPrevistaParto: 'nao_sabe', mesesGestacao: 3 })).toEqual({
      tipo: 'pergunta',
      campo: 'jaTrabalhouCarteira',
    })
  })

  it('estimativa dentro do período de graça: reunião com tag reabordar_data_estimada', () => {
    // hoje 2024-09-01, 3 meses → parto estimado 2025-03-01; perda em 2025-05-16
    expect(m(gestante({ dataPrevistaParto: 'nao_sabe', mesesGestacao: 3 }))).toMatchObject({
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: ['reabordar_data_estimada'],
    })
  })

  it('estimativa fora do período de graça: desqualificado, ainda com a tag', () => {
    const r = gestante({
      demissao: { tipo: 'data', data: '2023-01-10' }, // perda em 2024-03-16 (12 m) a 2026-03-16 (36 m)
      dataPrevistaParto: 'nao_sabe',
      mesesGestacao: 1,
      recebeuSeguroDesemprego: false,
      anosCarteira: 2,
    })
    expect(m(r)).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
      tags: ['reabordar_data_estimada'],
    })
  })

  it('tag acompanha também a reunião por falta de carteira (M3 = não)', () => {
    expect(
      m({
        situacao: 'gestante',
        dataPrevistaParto: 'nao_sabe',
        mesesGestacao: 4,
        jaTrabalhouCarteira: false,
      }),
    ).toMatchObject({ desfecho: 'marcar_reuniao', tags: ['reabordar_data_estimada'] })
  })
})

describe('estimarDataParto — hoje + (9 − meses de gestação) meses', () => {
  it.each([
    ['2024-09-01', 3, '2025-03-01'],
    ['2024-09-01', 0, '2025-06-01'],
    ['2024-09-01', 9, '2024-09-01'],
    ['2024-05-31', 6, '2024-08-31'],
    ['2024-05-31', 5, '2024-09-30'], // setembro não tem dia 31
    ['2023-05-31', 6, '2023-08-31'],
    ['2023-06-30', 1, '2024-02-29'], // bissexto
    ['2022-06-30', 1, '2023-02-28'],
  ])('hoje %s, %i meses → %s', (hoje, meses, esperado) => {
    expect(estimarDataParto(hoje, meses)).toBe(esperado)
  })

  it.each([-1, 10, 2.5, Number.NaN])('rejeita mesesGestacao = %j', (meses) => {
    expect(() => estimarDataParto('2024-09-01', meses)).toThrow(RangeError)
  })
})

describe('desfechoMaternidade — ramo filho já nascido (M5 a M7)', () => {
  it('M5: pergunta se o filho tem até 5 anos', () => {
    expect(m({ situacao: 'nascido' })).toEqual({ tipo: 'pergunta', campo: 'filhoAte5Anos' })
  })

  it('M5 = não: desqualificado (ponto 5)', () => {
    expect(m({ situacao: 'nascido', filhoAte5Anos: false })).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'filho_acima_de_5_anos',
      tags: [],
    })
  })

  it('M5a: pergunta a data de nascimento (lacuna A)', () => {
    expect(m({ situacao: 'nascido', filhoAte5Anos: true })).toEqual({
      tipo: 'pergunta',
      campo: 'dataNascimento',
    })
  })

  it('M6: pergunta se já trabalhou de carteira (ponto 3, igual ao ramo gestante)', () => {
    expect(m({ situacao: 'nascido', filhoAte5Anos: true, dataNascimento: '2025-01-10' })).toEqual({
      tipo: 'pergunta',
      campo: 'jaTrabalhouCarteira',
    })
  })

  it('M6 = não: pergunta M6a (MEI, autônoma ou rural)', () => {
    expect(
      m({
        situacao: 'nascido',
        filhoAte5Anos: true,
        dataNascimento: '2025-01-10',
        jaTrabalhouCarteira: false,
      }),
    ).toEqual({ tipo: 'pergunta', campo: 'atividadeSemCarteira' })
  })

  it.each(['mei', 'autonoma', 'rural'] as const)('M6a = %s: marcar reunião (ponto 4)', (a) => {
    expect(
      m({
        situacao: 'nascido',
        filhoAte5Anos: true,
        dataNascimento: '2025-01-10',
        jaTrabalhouCarteira: false,
        atividadeSemCarteira: a,
      }),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'sem_carteira_atividade_propria',
      tags: [],
    })
  })

  it('M6a = nenhuma: desqualificado, sem qualidade de segurada no nascimento (decisão de 02/12)', () => {
    expect(
      m({
        situacao: 'nascido',
        filhoAte5Anos: true,
        dataNascimento: '2025-01-10',
        jaTrabalhouCarteira: false,
        atividadeSemCarteira: 'nenhuma',
      }),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_qualidade_segurada',
      tags: [],
    })
  })

  it('M7: pergunta a data da última demissão', () => {
    expect(
      m({
        situacao: 'nascido',
        filhoAte5Anos: true,
        dataNascimento: '2025-01-10',
        jaTrabalhouCarteira: true,
      }),
    ).toEqual({ tipo: 'pergunta', campo: 'demissao' })
  })

  it('M7 = não informou: desqualificado', () => {
    expect(
      m(nascido({ dataNascimento: '2025-01-10', demissao: { tipo: 'nao_informou' } })),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'demissao_nao_informada',
      tags: [],
    })
  })

  it('M7 = avulso: desqualificado, motivo "trabalho sem registro" (ponto 6)', () => {
    expect(m(nascido({ dataNascimento: '2025-01-10', demissao: { tipo: 'avulso' } }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'trabalho_sem_registro',
      tags: [],
    })
  })

  it('M7 = ainda não foi demitida: desqualificado, motivo próprio (ponto 7)', () => {
    expect(
      m(nascido({ dataNascimento: '2025-01-10', demissao: { tipo: 'nao_demitida' } })),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'ainda_empregada',
      tags: [],
    })
  })

  it('demitida antes de engravidar, ainda no período de graça no parto: reunião (ponto 3)', () => {
    // Demissão em 10/03/2024, gravidez a partir de 05/2024, nascimento em 10/01/2025.
    expect(m(nascido({ dataNascimento: '2025-01-10' }))).toMatchObject({
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
    })
  })
})

describe('desfechoMaternidade — análise PG', () => {
  it('até 12 meses (+ prazo até o dia 15 do 2º mês): reunião sem perguntas extras', () => {
    expect(m(nascido({ dataNascimento: '2025-05-15' }))).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: [],
      periodoDeGraca: { meses: 12, dataPerda: '2025-05-16', mantemQualidade: true },
    })
  })

  it('passou da faixa de 12: pergunta seguro-desemprego', () => {
    expect(m(nascido({ dataNascimento: '2025-05-16' }))).toEqual({
      tipo: 'pergunta',
      campo: 'recebeuSeguroDesemprego',
    })
  })

  it('faixa de 24 com seguro-desemprego: reunião sem perguntar anos de carteira', () => {
    expect(
      m(nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: true })),
    ).toMatchObject({ desfecho: 'marcar_reuniao', periodoDeGraca: { meses: 24 } })
  })

  it('faixa de 24 sem seguro-desemprego: pergunta anos de carteira', () => {
    expect(m(nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false }))).toEqual({
      tipo: 'pergunta',
      campo: 'anosCarteira',
    })
  })

  it('faixa de 24 sem seguro e com 10 anos de carteira: reunião (ponto 9)', () => {
    expect(
      m(
        nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false, anosCarteira: 10 }),
      ),
    ).toMatchObject({ desfecho: 'marcar_reuniao', periodoDeGraca: { meses: 24 } })
  })

  it('faixa de 24 sem seguro e com 9 anos de carteira: desqualificado (ponto 10)', () => {
    expect(
      m(nascido({ dataNascimento: '2026-05-15', recebeuSeguroDesemprego: false, anosCarteira: 9 })),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
      tags: [],
    })
  })

  it('faixa de 24: dia 16 com seguro já não basta, pergunta anos de carteira', () => {
    expect(m(nascido({ dataNascimento: '2026-05-16', recebeuSeguroDesemprego: true }))).toEqual({
      tipo: 'pergunta',
      campo: 'anosCarteira',
    })
  })

  it('faixa de 36 com seguro e 10 anos: reunião', () => {
    expect(
      m(nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: true, anosCarteira: 10 })),
    ).toMatchObject({ desfecho: 'marcar_reuniao', periodoDeGraca: { meses: 36 } })
  })

  it('faixa de 36 sem seguro: desqualificado sem perguntar anos (ponto 10)', () => {
    expect(
      m(nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: false })),
    ).toMatchObject({ desfecho: 'desqualificado', motivo: 'fora_do_periodo_de_graca' })
  })

  it('faixa de 36 com seguro e 9 anos: desqualificado (ponto 10)', () => {
    expect(
      m(nascido({ dataNascimento: '2027-05-15', recebeuSeguroDesemprego: true, anosCarteira: 9 })),
    ).toMatchObject({ desfecho: 'desqualificado', motivo: 'fora_do_periodo_de_graca' })
  })

  it('além de 36 meses: desqualificado sem perguntas extras (ponto 10)', () => {
    expect(m(nascido({ dataNascimento: '2027-05-16' }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
      tags: [],
    })
  })

  it.each(['2024-01-05', '2024-03-10'])(
    'nascimento em %s, antes ou no dia da demissão: pergunta M7a (decisão de 02/12)',
    (dataNascimento) => {
      expect(m(nascido({ dataNascimento }))).toEqual({
        tipo: 'pergunta',
        campo: 'trabalhavaNoNascimento',
      })
    },
  )

  it('gestante com demissão no dia do parto (data estimada): humano, sem tag', () => {
    expect(m(gestante({ dataPrevistaParto: '2024-03-10' }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'encaminhar_humano',
      motivo: 'demissao_apos_fato_gerador',
      tags: [],
    })
  })

  it('rejeita data de nascimento inválida', () => {
    expect(() => m(nascido({ dataNascimento: '2025-13-01' }))).toThrow(RangeError)
  })
})

describe('desfechoMaternidade — M7a a M7c: saída no dia do nascimento ou depois (decisão de 02/12)', () => {
  /** Nasceu em 10/01/2024 e a última saída foi em 10/03/2024, depois do nascimento. */
  const depois = (r: Partial<RespostasMaternidade> = {}) =>
    nascido({ dataNascimento: '2024-01-10', ...r })

  it('M7a sim: pergunta M7b (licença paga pela empresa)', () => {
    expect(m(depois({ trabalhavaNoNascimento: true }))).toEqual({
      tipo: 'pergunta',
      campo: 'licencaPagaPelaEmpresa',
    })
  })

  it('M7b sim: desqualificado, licença já recebida', () => {
    expect(m(depois({ trabalhavaNoNascimento: true, licencaPagaPelaEmpresa: true }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'licenca_ja_recebida',
      tags: [],
    })
  })

  it('M7b não: reunião com tag licenca_nao_paga', () => {
    expect(m(depois({ trabalhavaNoNascimento: true, licencaPagaPelaEmpresa: false }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'licenca_nao_paga',
      tags: ['licenca_nao_paga'],
    })
  })

  it('M7a não: pergunta M7c (saída do último emprego antes do nascimento)', () => {
    expect(m(depois({ trabalhavaNoNascimento: false }))).toEqual({
      tipo: 'pergunta',
      campo: 'saidaAntesDoNascimento',
    })
  })

  it('M7c: análise PG com a nova data (12 meses → reunião)', () => {
    expect(
      m(depois({ trabalhavaNoNascimento: false, saidaAntesDoNascimento: '2023-06-01' })),
    ).toMatchObject({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'periodo_de_graca',
      tags: [],
      periodoDeGraca: { meses: 12 },
    })
  })

  it('M7c: análise PG com a nova data (além de 36 meses → desqualificado)', () => {
    expect(
      m(depois({ trabalhavaNoNascimento: false, saidaAntesDoNascimento: '2019-01-01' })),
    ).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'fora_do_periodo_de_graca',
      tags: [],
    })
  })

  it('M7c: faixa de 24 meses pergunta o seguro-desemprego', () => {
    expect(
      m(depois({ trabalhavaNoNascimento: false, saidaAntesDoNascimento: '2022-06-01' })),
    ).toEqual({ tipo: 'pergunta', campo: 'recebeuSeguroDesemprego' })
  })

  it.each(['2024-01-10', '2024-02-01'])(
    'M7c em %s, no dia do nascimento ou depois: pergunta de novo',
    (saidaAntesDoNascimento) => {
      expect(m(depois({ trabalhavaNoNascimento: false, saidaAntesDoNascimento }))).toEqual({
        tipo: 'pergunta',
        campo: 'saidaAntesDoNascimento',
      })
    },
  )

  it('M7a/M7b não são perguntados quando a saída foi antes do nascimento', () => {
    expect(m(nascido({ dataNascimento: '2024-06-01' }))).toMatchObject({
      tipo: 'desfecho',
      motivo: 'periodo_de_graca',
    })
  })

  it('rejeita data inválida no M7c', () => {
    expect(() =>
      m(depois({ trabalhavaNoNascimento: false, saidaAntesDoNascimento: '2023-02-30' })),
    ).toThrow(RangeError)
  })
})
