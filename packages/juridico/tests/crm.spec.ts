import { describe, expect, it } from 'vitest'
import {
  camposDaTriagem,
  conclusaoDaTriagem,
  ETAPA_DO_RESULTADO,
  MOTIVO_ERRO,
  rotuloCampoTriagem,
  sensiveisDaTriagem,
} from '../src/triagem/crm'
import { formatarReais } from '../src/triagem/interpretar'
import {
  conversar,
  iniciarDialogo,
  responderDialogo,
  type ConfigTriagem,
  type TextosFim,
} from '../src/triagem/dialogo'

const CONFIG: ConfigTriagem = {
  nomeEscritorio: 'Escritório Teste',
  salarioMinimo: 162_100,
  hoje: '2026-12-02',
}
const FIM: TextosFim = { encerrada: ['fim'], erro: ['erro'] }

const digitar = (...textos: string[]) =>
  conversar(
    textos.map((texto) => ({ texto, hora: '10:00' })),
    CONFIG,
    '09:59',
    FIM,
  )

/** Passo a passo, como o bot (estado do diálogo disponível no fim). */
function passos(...textos: string[]) {
  let p = iniciarDialogo(CONFIG)
  for (const t of textos) p = responderDialogo(p.estado, t, CONFIG, FIM)
  return { leitura: p.leitura, anotacoes: p.estado.anotacoes, estado: p.estado }
}

describe('campos da triagem', () => {
  it('maternidade: campos legíveis, datas em ISO', () => {
    const c = digitar('grávida', '1', '20/05/2027', 'sim', '10/03/2026')
    expect(camposDaTriagem(c.leitura)).toEqual({
      situacao: 'grávida',
      dataPrevistaParto: '2027-05-20',
      jaTrabalhouCarteira: true,
      ultimaSaidaCarteira: '2026-03-10',
    })
  })

  it('BPC: família, renda e Bolsa Família; laudo nunca vai para os campos abertos', () => {
    const c = digitar('autismo', 'sim', 'sim', '2', 'sim', '1200', 'não', 'sim')
    const campos = camposDaTriagem(c.leitura, c.anotacoes)
    expect(campos).toEqual({
      moramComACrianca: 'mãe e pai, 2 irmãos, outras pessoas',
      pessoasNaCasa: 5,
      rendaFamiliar: formatarReais(120_000),
      recebeBolsaFamilia: false,
      maisAlguemNaCasa: 'sim',
    })
    expect(JSON.stringify(campos)).not.toMatch(/laudo/i)
    expect(sensiveisDaTriagem(c.leitura)).toEqual([{ tipo: 'laudo', valor: 'autismo: sim' }])
  })

  it('sem fluxo: nada', () => {
    expect(camposDaTriagem(null)).toEqual({})
  })

  it('abandono no meio do BPC: respostas parciais da família e da renda entram nos campos', () => {
    const c = passos('autismo', 'sim', 'não')
    expect(camposDaTriagem(c.leitura, c.anotacoes, c.estado)).toEqual({
      moramComACrianca: 'mãe: sim, pai: não (incompleto)',
    })
    const d = passos('autismo', 'sim', 'sim', 'não', '0', 'não', 'não sei', 'sim', '900')
    expect(camposDaTriagem(d.leitura, d.anotacoes, d.estado)).toMatchObject({
      pessoasNaCasa: 3,
      rendaPorPartes: `${formatarReais(90_000)} (trabalho) (incompleto)`,
    })
    expect(sensiveisDaTriagem(null)).toEqual([])
    expect(conclusaoDaTriagem(null)).toBeNull()
  })
})

describe('conclusão', () => {
  it('em andamento: null', () => {
    expect(conclusaoDaTriagem(digitar('autismo', 'sim').leitura)).toBeNull()
  })

  it('BPC sem laudo: desqualificado, retorno em 60 dias e campos do atendimento', () => {
    const c = digitar('autismo', 'sim', 'não', 'não', '1', 'não', '800', 'sim', 'não')
    const r = conclusaoDaTriagem(c.leitura, c.anotacoes)!
    expect(r).toMatchObject({
      resultado: 'desqualificado',
      codigo: 'sem_laudo',
      motivo: 'Criança ainda sem laudo médico (sem_laudo)',
      retornoEmDias: 60,
      tags: ['bpc_bolsa_familia'],
      camposAtendimento: {
        roteiro_triagem: 'bpc_loas',
        resultado_triagem: 'desqualificado',
        motivo_resultado: 'Criança ainda sem laudo médico (sem_laudo)',
        pessoas_na_casa: 3,
        renda_familiar_mensal: 800,
      },
    })
    expect(r.resumo).toContain('Resultado: Desqualificado')
    expect(r.resumo).toContain('Retorno em 60 dias')
    expect(r.resumo).not.toMatch(/laudo médico de autismo|tem laudo/i)
    expect(r.resumo).toContain('Motivo: Criança ainda sem laudo médico\n')
    expect(ETAPA_DO_RESULTADO[r.resultado]).toBe('Desqualificado')
  })

  it('maternidade com período de graça: reunião, datas nos campos do atendimento', () => {
    const c = digitar('meu bebê nasceu', '2', 'sim', '15/03/2025', 'sim', '10/01/2025')
    const r = conclusaoDaTriagem(c.leitura)!
    expect(r.resultado).toBe('reuniao')
    expect(r.camposAtendimento).toMatchObject({
      roteiro_triagem: 'salario_maternidade',
      data_parto: '2025-03-15',
      data_ultima_demissao: '2025-01-10',
    })
    expect(r.resumo).toContain('- Data de nascimento do bebê: 15/03/2025')
    expect(r.resumo).toContain('- Situação: bebê já nasceu')
    expect(r.resumo).toContain('- Já trabalhou de carteira assinada: sim')
    expect(r.resumo).toContain('Triagem da Deyzi: Salário-maternidade')
    // Nota legível: sem código interno do motivo nem chave técnica
    expect(r.resumo).not.toMatch(/\([a-z_]+\)$|data nascimento|ja trabalhou/m)
    expect(ETAPA_DO_RESULTADO.reuniao).toBe('Qualificado')
  })

  it('erro do motor: vai para a equipe', () => {
    const r = conclusaoDaTriagem({
      fluxo: 'bpc',
      respostas: {},
      resultado: { tipo: 'erro', mensagem: 'Parcela de renda inválida' },
    })!
    expect(r).toMatchObject({ resultado: 'humano', codigo: 'erro', motivo: MOTIVO_ERRO })
    expect(ETAPA_DO_RESULTADO.humano).toBe('Com a equipe')
  })
})

describe('rótulos dos campos da triagem', () => {
  it('campo conhecido tem nome em português; desconhecido vira frase', () => {
    expect(rotuloCampoTriagem('filhoAte5Anos')).toBe('Filho com até 5 anos')
    expect(rotuloCampoTriagem('recebeBolsaFamilia')).toBe('Recebe Bolsa Família')
    expect(rotuloCampoTriagem('algumCampoNovo')).toBe('Algum campo novo')
    expect(rotuloCampoTriagem('outro_campo')).toBe('Outro campo')
  })
})

describe('planejamento previdenciário', () => {
  const COMPLETO = ['3', '54', '28', 'não'] as const

  it('qualificado, tarefa de contato hoje e nota com as 3 respostas', () => {
    const c = conclusaoDaTriagem(digitar(...COMPLETO).leitura)
    expect(c).toMatchObject({
      resultado: 'reuniao',
      codigo: 'planejamento_previdenciario',
      retornoEmDias: 0,
      tituloRetorno: 'Entrar em contato: planejamento previdenciário',
      camposAtendimento: {
        roteiro_triagem: 'planejamento_previdenciario',
        resultado_triagem: 'reuniao',
      },
    })
    expect(ETAPA_DO_RESULTADO[c!.resultado]).toBe('Qualificado')
    expect(c!.resumo).toContain('Triagem da Deyzi: Planejamento previdenciário')
    expect(c!.resumo).toContain('Motivo: Planejamento previdenciário: contato da equipe')
    expect(c!.resumo).toContain('Contato da equipe: hoje')
    expect(c!.resumo).toContain('- Idade: 54 anos')
    expect(c!.resumo).toContain('- Tempo de contribuição (estimativa do cliente): 28 anos')
    expect(c!.resumo).toContain('- Já foi servidor público: não')
    expect(c!.resumo).toContain('Regras 0.6.0')
    expect(sensiveisDaTriagem(digitar(...COMPLETO).leitura)).toEqual([])
  })

  it('sem conclusão enquanto faltam respostas; campos parciais ficam para quem abandona', () => {
    const l = digitar('3', '54').leitura
    expect(conclusaoDaTriagem(l)).toBeNull()
    expect(camposDaTriagem(l)).toEqual({ idade: '54 anos' })
    expect(camposDaTriagem(digitar('3', '58', 'não sei', 'não sei').leitura)).toEqual({
      idade: '58 anos',
      tempoContribuicaoEstimado: 'não sabe',
      servidorPublico: 'não sabe',
    })
  })

  it('outros desfechos não mudam o título da tarefa', () => {
    const c = conclusaoDaTriagem(
      digitar('autismo', 'sim', 'não', 'não', '1', 'não', '800', 'sim', 'não').leitura,
    )
    expect(c).not.toBeNull()
    expect(c!.tituloRetorno).toBeNull()
  })
})
