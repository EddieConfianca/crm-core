/**
 * O que a triagem do bot grava no CRM da ColaresJur: campos da triagem (abertos), campos
 * personalizados do atendimento, dados sensíveis (cifrados pelo app) e o resumo em nota.
 * Funções puras; quem grava é o app (apps/web/lib/bot).
 *
 * CLAUDE.md, regra 6: CPF e saúde nunca em campo aberto. O laudo de autismo (B4) só sai
 * em `sensiveis`, que o app grava cifrado em `dado_sensivel`.
 */
import {
  tamanhoGrupoFamiliar,
  VERSAO_REGRAS,
  type MotivoBpc,
  type MotivoMaternidade,
  type MotivoPlanejamento,
  type RespostasBpc,
  type RespostasMaternidade,
  type RespostasPlanejamento,
  type Tag,
} from '@crmcore/regras'
import type { Anotacao, EstadoDialogo, Leitura } from './dialogo'
import { formatarDataBr, formatarReais } from './interpretar'
import type { Fluxo } from './palavras-chave'

/**
 * Origem do lead criado pelo bot (contato.origem = whatsapp; este texto vai em origem_detalhe
 * e é o que aparece na tela). Decidida na 1ª mensagem: quem chega por anúncio do Meta
 * (Click-to-WhatsApp) traz os dados do anúncio embutidos na mensagem.
 */
export const ORIGEM_META_ADS = 'Meta Ads (tráfego pago)'
export const ORIGEM_WHATSAPP_ORGANICO = 'WhatsApp (orgânico)'
export const ORIGEM_INSTAGRAM_ORGANICO = 'Instagram (orgânico)'
export const ORIGEM_FACEBOOK_ORGANICO = 'Facebook (orgânico)'

const ORGANICO = {
  whatsapp: ORIGEM_WHATSAPP_ORGANICO,
  instagram: ORIGEM_INSTAGRAM_ORGANICO,
  facebook: ORIGEM_FACEBOOK_ORGANICO,
} as const

/** Origem do lead: anúncio do Meta em qualquer rede, ou orgânico de cada rede. */
export const origemDoLead = (veioDeAnuncio: boolean, canal: keyof typeof ORGANICO = 'whatsapp') =>
  veioDeAnuncio ? ORIGEM_META_ADS : ORGANICO[canal]

/** Etapa do funil padrão (Comercial) enquanto a triagem corre ou se a pessoa abandona. */
export const ETAPA_DA_TRIAGEM = 'Triagem pelo bot'

/** Chave do roteiro (triagem.roteiro e seed da conta mestre). */
export const ROTEIRO_DO_FLUXO: Record<Fluxo, string> = {
  maternidade: 'salario_maternidade',
  bpc: 'bpc_loas',
  planejamento: 'planejamento_previdenciario',
}

/** Nome do benefício (servico) de cada fluxo no seed da conta mestre. */
export const BENEFICIO_DO_FLUXO: Record<Fluxo, string> = {
  maternidade: 'Salário-maternidade',
  bpc: 'BPC/LOAS',
  planejamento: 'Planejamento previdenciário',
}

/** Resultado gravado em triagem.desfecho (e no campo `resultado_triagem` do atendimento). */
export type ResultadoCrm = 'reuniao' | 'desqualificado' | 'humano'

/**
 * Etapa do funil padrão (Comercial) para onde o atendimento vai em cada resultado
 * (etapas do seed da conta mestre, packages/db/seed/colaresjur/config.ts):
 * reunião = para o advogado; humano = para a equipe; desqualificado = perdido, com o motivo
 * do desfecho como motivo da perda.
 */
export const ETAPA_DO_RESULTADO: Record<ResultadoCrm, string> = {
  reuniao: 'Qualificado',
  humano: 'Com a equipe',
  desqualificado: 'Desqualificado',
}

export const MOTIVOS: Record<MotivoMaternidade | MotivoBpc | MotivoPlanejamento, string> = {
  sem_carteira_guia_inss: 'Sem carteira; pode haver caminho pagando a guia do INSS',
  sem_carteira_atividade_propria: 'Sem carteira, com atividade própria (MEI, autônoma ou rural)',
  sem_qualidade_segurada: 'Sem vínculo com o INSS quando o bebê nasceu',
  periodo_de_graca: 'Dentro do período de graça',
  fora_do_periodo_de_graca: 'Fora do período de graça',
  demissao_nao_informada: 'Não informou a data da última saída de emprego de carteira',
  trabalho_sem_registro: 'Trabalho sem registro na carteira',
  ainda_empregada: 'Ainda empregada de carteira: quem paga é a empresa',
  gestante_ainda_empregada: 'Gestante ainda empregada de carteira: quem paga é a empresa',
  gestante_sem_data_demissao: 'Gestante sem a data da última demissão',
  filho_acima_de_5_anos: 'Filho com mais de 5 anos',
  demissao_apos_fato_gerador: 'Demissão depois da data do parto: caso para a equipe',
  licenca_ja_recebida: 'Licença-maternidade já paga pela empresa',
  licenca_nao_paga: 'Estava de carteira no nascimento e a licença não foi paga',
  renda_acima_do_limite: 'Renda por pessoa acima do limite',
  renda_desconhecida: 'Renda da casa não informada',
  sem_laudo: 'Criança ainda sem laudo médico',
  renda_dentro_do_limite_com_laudo: 'Renda dentro do limite e criança com laudo',
  planejamento_previdenciario: 'Planejamento previdenciário: contato da equipe',
}

/** Motivo de quando o motor de regras falha: a conversa vai para a equipe. */
export const MOTIVO_ERRO = 'Erro no motor de regras: a conversa passou para a equipe'

type Valor = string | number | boolean

export interface DadoSensivel {
  /** dado_sensivel.tipo */
  tipo: 'laudo'
  valor: string
}

export interface ConclusaoCrm {
  resultado: ResultadoCrm
  /** Texto legível com o código do motor entre parênteses. */
  motivo: string
  /** Código do motor (`sem_laudo`), ou `erro`. */
  codigo: string
  tags: Tag[]
  retornoEmDias: number | null
  /** Título da tarefa de retorno, quando o desfecho pede um diferente do padrão do app. */
  tituloRetorno: string | null
  /** Campos personalizados do atendimento (negócio), pelo nome interno. */
  camposAtendimento: Record<string, Valor | null>
  /** Nota no atendimento com o resumo da triagem. */
  resumo: string
}

const simNao = (v: boolean) => (v ? 'sim' : 'não')

/**
 * Campos da triagem para a tela (triagem.campos). Nada sensível aqui.
 * Com `parcial` (estado do diálogo), entram também as respostas de blocos ainda não
 * terminados (família do B1, renda por partes do B2a): quem abandona no meio fica com
 * tudo o que respondeu.
 */
export function camposDaTriagem(
  leitura: Leitura | null,
  anotacoes: readonly Anotacao[] = [],
  parcial?: Pick<EstadoDialogo, 'b1' | 'b2a'>,
): Record<string, Valor> {
  if (!leitura) return {}
  const campos =
    leitura.fluxo === 'maternidade'
      ? camposMaternidade(leitura.respostas)
      : leitura.fluxo === 'planejamento'
        ? camposPlanejamento(leitura.respostas)
        : camposBpc(leitura.respostas)
  for (const a of anotacoes) {
    if (a.passo === 'B1') campos.maisAlguemNaCasa = a.texto
  }
  if (leitura.fluxo === 'bpc' && parcial) {
    const r = leitura.respostas
    const b1 = parcial.b1
    if (!r.familia && Object.keys(b1).length) {
      const partes: string[] = []
      if (b1.mae !== undefined) partes.push(`mãe: ${simNao(b1.mae)}`)
      if (b1.pai !== undefined) partes.push(`pai: ${simNao(b1.pai)}`)
      if (b1.padrasto !== undefined) partes.push(`padrasto ou madrasta: ${simNao(b1.padrasto)}`)
      if (b1.irmaos !== undefined) partes.push(`irmãos solteiros: ${b1.irmaos}`)
      campos.moramComACrianca = `${partes.join(', ')} (incompleto)`
    }
    const parcelas = parcial.b2a.parcelas
    if (!r.rendaPorPartes && parcelas.length) {
      campos.rendaPorPartes = `${parcelas
        .map((p) => `${formatarReais(p.valor)} (${p.origem})`)
        .join(' + ')} (incompleto)`
    }
  }
  return campos
}

function camposMaternidade(r: RespostasMaternidade): Record<string, Valor> {
  const c: Record<string, Valor> = {}
  if (r.situacao) c.situacao = r.situacao === 'gestante' ? 'grávida' : 'bebê já nasceu'
  if (r.dataPrevistaParto) {
    c.dataPrevistaParto = r.dataPrevistaParto === 'nao_sabe' ? 'não sabe' : r.dataPrevistaParto
  }
  if (r.mesesGestacao !== undefined) c.mesesGestacao = r.mesesGestacao
  if (r.jaTrabalhouCarteira !== undefined) c.jaTrabalhouCarteira = r.jaTrabalhouCarteira
  if (r.demissao) {
    c.ultimaSaidaCarteira =
      r.demissao.tipo === 'data'
        ? r.demissao.data
        : {
            nao_demitida: 'ainda trabalha de carteira',
            avulso: 'trabalho sem registro',
            nao_informou: 'não informou',
          }[r.demissao.tipo]
  }
  if (r.trabalhavaNoNascimento !== undefined) {
    c.trabalhavaNoNascimento = r.trabalhavaNoNascimento
  }
  if (r.licencaPagaPelaEmpresa !== undefined) {
    c.licencaPagaPelaEmpresa = r.licencaPagaPelaEmpresa
  }
  if (r.saidaAntesDoNascimento) c.saidaAntesDoNascimento = r.saidaAntesDoNascimento
  if (r.filhoAte5Anos !== undefined) c.filhoAte5Anos = r.filhoAte5Anos
  if (r.dataNascimento) c.dataNascimento = r.dataNascimento
  if (r.atividadeSemCarteira) {
    c.atividadeSemCarteira = {
      mei: 'MEI',
      autonoma: 'autônoma',
      rural: 'rural',
      nenhuma: 'nenhuma',
    }[r.atividadeSemCarteira]
  }
  if (r.recebeuSeguroDesemprego !== undefined) {
    c.recebeuSeguroDesemprego = r.recebeuSeguroDesemprego
  }
  if (r.anosCarteira !== undefined) c.anosCarteira = r.anosCarteira
  return c
}

function descreverFamilia(familia: NonNullable<RespostasBpc['familia']>): string {
  const n = (m: string) => familia.filter((x) => x === m).length
  const partes: string[] = []
  if (n('pai_mae')) partes.push(n('pai_mae') === 2 ? 'mãe e pai' : 'mãe ou pai')
  if (n('padrasto_madrasta')) partes.push('padrasto ou madrasta')
  const irmaos = n('irmao_solteiro')
  if (irmaos) partes.push(irmaos === 1 ? '1 irmão' : `${irmaos} irmãos`)
  if (n('outro')) partes.push('outras pessoas')
  return partes.length ? partes.join(', ') : 'só a criança'
}

function camposBpc(r: RespostasBpc): Record<string, Valor> {
  const c: Record<string, Valor> = {}
  if (r.familia) {
    c.moramComACrianca = descreverFamilia(r.familia)
    c.pessoasNaCasa = tamanhoGrupoFamiliar(r.familia)
  }
  if (r.rendaFamiliar !== undefined) {
    c.rendaFamiliar = r.rendaFamiliar === 'nao_sabe' ? 'não sabe' : formatarReais(r.rendaFamiliar)
  }
  if (r.rendaPorPartes) {
    c.rendaPorPartes =
      r.rendaPorPartes.tipo === 'nao_estimou'
        ? 'não estimou'
        : r.rendaPorPartes.parcelas.length
          ? r.rendaPorPartes.parcelas
              .map((p) => `${formatarReais(p.valor)} (${p.origem})`)
              .join(' + ')
          : 'ninguém tem renda'
  }
  if (r.recebeBolsaFamilia !== undefined) c.recebeBolsaFamilia = r.recebeBolsaFamilia
  // temLaudo é saúde: vai para dado_sensivel (sensiveisDaTriagem), nunca aqui.
  return c
}

function camposPlanejamento(r: RespostasPlanejamento): Record<string, Valor> {
  const c: Record<string, Valor> = {}
  if (r.idade !== undefined) c.idade = `${r.idade} anos`
  if (r.tempoContribuicao !== undefined) {
    c.tempoContribuicaoEstimado =
      r.tempoContribuicao === 'nao_sabe'
        ? 'não sabe'
        : r.tempoContribuicao === 1
          ? '1 ano'
          : `${r.tempoContribuicao} anos`
  }
  if (r.servidorPublico !== undefined) {
    c.servidorPublico = r.servidorPublico === 'nao_sabe' ? 'não sabe' : r.servidorPublico
  }
  return c
}

/** Dados sensíveis da triagem, para o app gravar cifrados em `dado_sensivel`. */
export function sensiveisDaTriagem(leitura: Leitura | null): DadoSensivel[] {
  if (leitura?.fluxo === 'bpc' && leitura.respostas.temLaudo !== undefined) {
    return [{ tipo: 'laudo', valor: `autismo: ${simNao(leitura.respostas.temLaudo)}` }]
  }
  return []
}

const RESULTADO_DO_DESFECHO = {
  marcar_reuniao: 'reuniao',
  desqualificado: 'desqualificado',
  // Quem paga é a empresa: não há caso para o escritório agora.
  orientar_empresa: 'desqualificado',
  encaminhar_humano: 'humano',
} as const satisfies Record<string, ResultadoCrm>

const NOME_RESULTADO: Record<ResultadoCrm, string> = {
  // Desfecho "marcar reunião" = qualificado; reunião marcada só quando a pessoa escolhe horário.
  reuniao: 'Qualificado',
  desqualificado: 'Desqualificado',
  humano: 'Encaminhada à equipe',
}

/** Formata o valor de um campo para o resumo em texto. */
function textoDoValor(v: Valor): string {
  if (typeof v === 'boolean') return simNao(v)
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatarDataBr(v)
  return String(v)
}

/** Chave camelCase → rótulo ("dataPrevistaParto" → "data prevista parto"). */
/** Nome em português de cada campo de `camposDaTriagem` (nota do bot e tela do CRM). */
export const ROTULOS_CAMPOS_TRIAGEM: Record<string, string> = {
  situacao: 'Situação',
  dataPrevistaParto: 'Data prevista do parto',
  mesesGestacao: 'Meses de gravidez',
  jaTrabalhouCarteira: 'Já trabalhou de carteira assinada',
  ultimaSaidaCarteira: 'Última saída de emprego com carteira',
  trabalhavaNoNascimento: 'Trabalhava de carteira no nascimento',
  licencaPagaPelaEmpresa: 'Licença-maternidade paga pela empresa',
  filhoAte5Anos: 'Filho com até 5 anos',
  dataNascimento: 'Data de nascimento do bebê',
  atividadeSemCarteira: 'Trabalho por conta própria na gravidez',
  recebeuSeguroDesemprego: 'Recebeu seguro-desemprego',
  anosCarteira: 'Anos de carteira assinada',
  saidaAntesDoNascimento: 'Saiu do emprego antes do nascimento',
  moramComACrianca: 'Quem mora com a criança',
  maisAlguemNaCasa: 'Mais alguém na casa',
  pessoasNaCasa: 'Pessoas na casa',
  rendaFamiliar: 'Renda da casa por mês',
  rendaPorPartes: 'Renda por partes',
  recebeBolsaFamilia: 'Recebe Bolsa Família',
  idade: 'Idade',
  tempoContribuicaoEstimado: 'Tempo de contribuição (estimativa do cliente)',
  servidorPublico: 'Já foi servidor público',
}

/** "filhoAte5Anos" → "Filho com até 5 anos"; campo sem rótulo vira frase ("outro_campo" → "Outro campo"). */
export function rotuloCampoTriagem(chave: string): string {
  const conhecido = ROTULOS_CAMPOS_TRIAGEM[chave]
  if (conhecido) return conhecido
  const t = chave
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/**
 * Desfecho da triagem para o CRM: resultado, motivo, campos do atendimento e resumo.
 * `null` enquanto a triagem não acabou.
 */
export function conclusaoDaTriagem(
  leitura: Leitura | null,
  anotacoes: readonly Anotacao[] = [],
): ConclusaoCrm | null {
  if (!leitura) return null
  const r = leitura.resultado
  if (r.tipo === 'pergunta') return null

  const roteiro = ROTEIRO_DO_FLUXO[leitura.fluxo]
  const campos = camposDaTriagem(leitura, anotacoes)
  const erro = r.tipo === 'erro'
  const resultado: ResultadoCrm = erro ? 'humano' : RESULTADO_DO_DESFECHO[r.desfecho]
  const codigo = erro ? 'erro' : r.motivo
  const motivo = erro ? MOTIVO_ERRO : `${MOTIVOS[r.motivo]} (${r.motivo})`
  const tags = erro ? [] : r.tags
  const retornoEmDias = erro ? null : (r.retornoEmDias ?? null)

  const camposAtendimento: Record<string, Valor | null> = {
    roteiro_triagem: roteiro,
    resultado_triagem: resultado,
    motivo_resultado: motivo,
  }
  if (leitura.fluxo === 'maternidade') {
    const m = leitura.respostas
    const parto =
      m.dataNascimento ?? (m.dataPrevistaParto !== 'nao_sabe' ? m.dataPrevistaParto : undefined)
    if (parto) camposAtendimento.data_parto = parto
    const saida = m.demissao?.tipo === 'data' ? m.demissao.data : m.saidaAntesDoNascimento
    if (saida) camposAtendimento.data_ultima_demissao = saida
    if (m.recebeuSeguroDesemprego !== undefined) {
      camposAtendimento.recebeu_seguro_desemprego = m.recebeuSeguroDesemprego
    }
    if (m.anosCarteira !== undefined) camposAtendimento.anos_carteira = m.anosCarteira
  } else if (leitura.fluxo === 'bpc') {
    const b = leitura.respostas
    if (b.familia) camposAtendimento.pessoas_na_casa = tamanhoGrupoFamiliar(b.familia)
    if (typeof b.rendaFamiliar === 'number') {
      camposAtendimento.renda_familiar_mensal = b.rendaFamiliar / 100
    } else if (b.rendaPorPartes?.tipo === 'estimada') {
      const total = b.rendaPorPartes.parcelas.reduce((s, p) => s + p.valor, 0)
      camposAtendimento.renda_familiar_mensal = total / 100
    }
  }

  const linhas = [
    `Triagem da Deyzi: ${BENEFICIO_DO_FLUXO[leitura.fluxo]}`,
    `Resultado: ${NOME_RESULTADO[resultado]}`,
    `Motivo: ${erro ? MOTIVO_ERRO : MOTIVOS[r.motivo]}`,
  ]
  if (retornoEmDias) linhas.push(`Retorno em ${retornoEmDias} dias`)
  if (retornoEmDias === 0) linhas.push('Contato da equipe: hoje')
  if (tags.length) linhas.push(`Tags: ${tags.join(', ')}`)
  const respostas = Object.entries(campos)
  if (respostas.length) {
    linhas.push('', 'Respostas:')
    for (const [k, v] of respostas) linhas.push(`- ${rotuloCampoTriagem(k)}: ${textoDoValor(v)}`)
  }
  if (erro) linhas.push('', `Erro: ${r.mensagem}`)
  linhas.push('', `Regras ${VERSAO_REGRAS} · roteiro ${roteiro}`)

  return {
    resultado,
    motivo,
    codigo,
    tags,
    retornoEmDias,
    tituloRetorno:
      leitura.fluxo === 'planejamento' && !erro
        ? 'Entrar em contato: planejamento previdenciário'
        : null,
    camposAtendimento,
    resumo: linhas.join('\n'),
  }
}
