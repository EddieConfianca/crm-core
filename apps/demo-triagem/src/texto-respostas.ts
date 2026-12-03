import type { MembroFamilia, RespostasBpc, RespostasMaternidade } from '@crmcore/regras'
import { formatarDataBr, formatarReais } from './dinheiro'
import type { EntradaBpc, EntradaMaternidade } from './estado'
import { OPCOES, RESPOSTA } from './mensagens'

/** Texto do balão da pessoa para cada resposta. */
export function textoRespostaMaternidade(e: EntradaMaternidade): string {
  if ('repetir' in e) return RESPOSTA.naoSei
  switch (e.campo) {
    case 'situacao':
      return OPCOES.situacao[e.valor]
    case 'dataPrevistaParto':
      return e.valor === 'nao_sabe' ? RESPOSTA.naoSei : formatarDataBr(e.valor)
    case 'mesesGestacao':
      return e.valor === 0 ? OPCOES.mesesMenosDeUm : OPCOES.meses(e.valor)
    case 'dataNascimento':
      return formatarDataBr(e.valor)
    case 'atividadeSemCarteira':
      return OPCOES.atividade[e.valor]
    case 'anosCarteira':
      return OPCOES.anos(e.valor)
    case 'demissao':
      return textoDemissao(e.valor)
    case 'filhoAte5Anos':
    case 'jaTrabalhouCarteira':
    case 'recebeuSeguroDesemprego':
      return e.valor ? OPCOES.sim : OPCOES.nao
  }
}

function textoDemissao(d: NonNullable<RespostasMaternidade['demissao']>): string {
  switch (d.tipo) {
    case 'data':
      return formatarDataBr(d.data)
    case 'nao_demitida':
      return OPCOES.demissao.naoDemitida
    case 'avulso':
      return OPCOES.demissao.avulso
    case 'nao_informou':
      return OPCOES.demissao.naoInformou
  }
}

export function textoRespostaBpc(e: EntradaBpc): string {
  switch (e.campo) {
    case 'familia':
      return textoFamilia(e.valor)
    case 'rendaFamiliar':
      return e.valor === 'nao_sabe' ? RESPOSTA.rendaNaoSabe : formatarReais(e.valor)
    case 'rendaPorPartes':
      return textoPartes(e.valor)
    case 'recebeBolsaFamilia':
    case 'temLaudo':
      return e.valor ? OPCOES.sim : OPCOES.nao
  }
}

function textoFamilia(familia: readonly MembroFamilia[]): string {
  if (familia.length === 0) return RESPOSTA.familiaVazia
  const contagem = new Map<MembroFamilia, number>()
  for (const m of familia) contagem.set(m, (contagem.get(m) ?? 0) + 1)
  return [...contagem].map(([m, n]) => `${n}× ${OPCOES.familia[m]}`).join('\n')
}

function textoPartes(p: NonNullable<RespostasBpc['rendaPorPartes']>): string {
  if (p.tipo === 'nao_estimou') return RESPOSTA.partesNaoEstimou
  if (p.parcelas.length === 0) return RESPOSTA.partesNenhuma
  return p.parcelas.map((x) => `${OPCOES.origem[x.origem]}: ${formatarReais(x.valor)}`).join('\n')
}
