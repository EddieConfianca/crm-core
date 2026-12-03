/*
 * ============================================================================
 *  TEXTO PROVISÓRIO, AGUARDA APROVAÇÃO DO ADVOGADO RESPONSÁVEL.
 *
 *  Todas as mensagens que o bot manda na simulação estão neste arquivo.
 *  Público: mães e pessoas em situação vulnerável. Frases curtas, palavras
 *  simples, sem termo jurídico e sem dizer "você não tem direito".
 *  Para revisar: altere só os textos entre aspas; os nomes à esquerda não mudam.
 * ============================================================================
 */
import type {
  AtividadeSemCarteira,
  CampoBpc,
  CampoMaternidade,
  Desfecho,
  MembroFamilia,
  MotivoBpc,
  MotivoMaternidade,
  ParcelaRenda,
} from '@crmcore/regras'
import type { Fluxo } from './palavras-chave'

export const STATUS_TEXTO = 'Texto provisório, aguarda aprovação'

export const AVISO_TOPO = 'Simulação para revisão interna — não digite dados reais'

export const INICIO = {
  saudacao:
    'Olá! Aqui é o atendimento do escritório. Me conte em poucas palavras o que você precisa, ou toque numa das opções abaixo.',
  naoEntendi: 'Desculpe, não consegui entender o assunto. Você pode tocar numa das opções abaixo?',
  placeholder: 'Escreva sua mensagem',
  fluxo: {
    maternidade: 'Salário-maternidade',
    bpc: 'Benefício (BPC/LOAS) para criança autista',
  } satisfies Record<Fluxo, string>,
}

export const BOAS_VINDAS: Record<Fluxo, string> = {
  maternidade:
    'Certo! Vou fazer algumas perguntas rápidas sobre o salário-maternidade. É só tocar na resposta ou escrever.',
  bpc: 'Certo! Vou fazer algumas perguntas rápidas sobre o benefício para a criança. É só tocar na resposta ou escrever.',
}

/* ------------------------------ Perguntas ------------------------------ */

export const PERGUNTA_MATERNIDADE: Record<CampoMaternidade, string> = {
  situacao: 'Você está grávida ou o bebê já nasceu?',
  dataPrevistaParto: 'Qual é a data prevista para o parto? Está no cartão da gestante.',
  mesesGestacao: 'Sem problema. Com quantos meses de gravidez você está hoje?',
  jaTrabalhouCarteira: 'Você já trabalhou de carteira assinada alguma vez?',
  demissao: 'Qual foi a data da sua última demissão de um trabalho de carteira assinada?',
  filhoAte5Anos: 'Seu filho ou sua filha tem até 5 anos de idade?',
  dataNascimento: 'Qual é a data de nascimento do seu filho ou da sua filha?',
  atividadeSemCarteira:
    'Durante a gravidez, você trabalhava por conta própria? Escolha a opção mais parecida.',
  recebeuSeguroDesemprego: 'Quando foi demitida desse trabalho, você recebeu seguro-desemprego?',
  anosCarteira:
    'Somando todos os empregos de carteira assinada, quantos anos você trabalhou, mais ou menos?',
}

/** M2 de novo, quando a pessoa não soube a data na primeira vez. */
export const PERGUNTA_M2_REPETIDA =
  'Tente olhar no cartão da gestante ou no último exame de ultrassom. Sabe a data prevista do parto?'

export const PERGUNTA_BPC: Record<CampoBpc, string> = {
  familia:
    'Quem mora na mesma casa que a criança? Toque em + para cada pessoa. Não conte a própria criança.',
  rendaFamiliar:
    'Quanto entra de dinheiro na casa por mês, somando tudo? Conte salário, bicos, pensão, benefícios e também o Bolsa Família.',
  rendaPorPartes:
    'Vamos fazer por partes. Para cada pessoa da casa que ganha algum dinheiro, diga de onde vem e quanto é por mês.',
  recebeBolsaFamilia: 'Alguém da casa recebe Bolsa Família?',
  temLaudo: 'A criança já tem diagnóstico ou laudo médico de autismo?',
}

/* ------------------------- Opções de resposta ------------------------- */

export const OPCOES = {
  sim: 'Sim',
  nao: 'Não',
  naoSei: 'Não sei',
  confirmar: 'Enviar',
  situacao: { gestante: 'Estou grávida', nascido: 'O bebê já nasceu' },
  mesesMenosDeUm: 'Menos de 1 mês',
  meses: (n: number) => (n === 1 ? '1 mês' : `${n} meses`),
  atividade: {
    mei: 'Era MEI',
    autonoma: 'Trabalhava por conta própria (autônoma)',
    rural: 'Trabalhava na roça (rural)',
    nenhuma: 'Nenhuma dessas',
  } satisfies Record<AtividadeSemCarteira, string>,
  demissao: {
    naoDemitida: 'Ainda trabalho de carteira',
    avulso: 'Era trabalho sem registro',
    naoInformou: 'Não lembro / prefiro não dizer',
  },
  anos: (n: number) => (n === 1 ? '1 ano' : `${n} anos`),
  familia: {
    pai_mae: 'Mãe ou pai',
    padrasto_madrasta: 'Padrasto ou madrasta',
    conjuge: 'Marido, esposa ou companheiro(a) da criança',
    irmao_solteiro: 'Irmão ou irmã solteiro(a)',
    filho_solteiro: 'Filho ou filha solteiro(a) da criança',
    enteado_solteiro: 'Enteado(a) solteiro(a) da criança',
    menor_tutelado: 'Criança sob tutela',
    outro: 'Outra pessoa (avó, tio, irmão casado...)',
  } satisfies Record<MembroFamilia, string>,
  familiaNinguem: 'A criança mora sozinha comigo',
  origem: {
    trabalho: 'Trabalho ou bico',
    beneficio: 'Benefício do governo',
    pensao: 'Pensão',
  } satisfies Record<ParcelaRenda['origem'], string>,
  adicionarParte: 'Adicionar',
  somarPartes: 'Pronto, pode somar',
  ninguemTemRenda: 'Ninguém da casa tem renda',
  naoConsigoEstimar: 'Não consigo dizer',
  valorPlaceholder: '0,00',
  anosPlaceholder: 'anos',
}

/* --------------------- Respostas mostradas no balão --------------------- */

export const RESPOSTA = {
  naoSei: 'Não sei',
  familiaVazia: 'Ninguém além da criança',
  rendaNaoSabe: 'Não sei',
  partesNaoEstimou: 'Não consigo dizer',
  partesNenhuma: 'Ninguém tem renda',
}

/* ------------------------------ Desfechos ------------------------------ */

export const DESFECHO_MATERNIDADE: Record<MotivoMaternidade, string> = {
  sem_carteira_guia_inss:
    'Obrigado pelas respostas! Mesmo sem carteira assinada, pode haver um caminho pagando uma guia do INSS. Vamos marcar uma conversa com o advogado para ver o seu caso.',
  sem_carteira_atividade_propria:
    'Obrigado pelas respostas! Vamos marcar uma conversa com o advogado para olhar o seu caso com calma.',
  periodo_de_graca:
    'Boa notícia: pelas datas que você passou, vale a pena o advogado olhar o seu caso. Vamos marcar uma conversa.',
  fora_do_periodo_de_graca:
    'Obrigado pelas respostas. Pelas datas informadas, infelizmente não conseguimos seguir com o pedido agora. Se alguma data estiver diferente, é só mandar mensagem de novo.',
  demissao_nao_informada:
    'Obrigado pelas respostas. Sem a data da última demissão, não conseguimos seguir agora. Quando tiver essa data (está na carteira de trabalho), mande mensagem de novo.',
  trabalho_sem_registro:
    'Obrigado pelas respostas. Quando o trabalho é sem registro na carteira, este pedido não costuma dar certo. Se você teve algum emprego de carteira assinada, mande mensagem de novo.',
  ainda_empregada:
    'Obrigado pelas respostas. Como você ainda trabalha de carteira assinada, quem paga o salário-maternidade é a própria empresa. Se a empresa não pagar, fale com a gente.',
  gestante_ainda_empregada:
    'Que bom que você ainda está trabalhando! Nesse caso, quem paga o salário-maternidade é a própria empresa, quando o bebê nascer. Se a empresa não pagar, volte a falar com a gente.',
  gestante_sem_data_demissao:
    'Obrigado! Vou passar a sua conversa para uma pessoa da nossa equipe, que vai continuar o atendimento por aqui.',
  filho_acima_de_5_anos:
    'Obrigado pelas respostas. O salário-maternidade só pode ser pedido até 5 anos depois do nascimento, então não conseguimos seguir com este pedido.',
  demissao_apos_fato_gerador:
    'Obrigado! O seu caso precisa de uma olhada mais de perto. Vou passar a conversa para uma pessoa da nossa equipe.',
}

export const DESFECHO_BPC: Record<MotivoBpc, string> = {
  renda_acima_do_limite:
    'Obrigado pelas respostas. Pela renda da casa, este benefício não pode ser pedido agora. Se a renda diminuir, mande mensagem de novo.',
  renda_desconhecida:
    'Obrigado! Para entender a renda da casa, vou passar a conversa para uma pessoa da nossa equipe.',
  sem_laudo:
    'Obrigado pelas respostas. Para pedir o benefício, a criança precisa de um laudo médico. Procure o posto de saúde ou o CAPS para fazer a avaliação. Daqui a uns 2 meses a gente volta a falar com você.',
  renda_dentro_do_limite_com_laudo:
    'Obrigado pelas respostas! Vale a pena o advogado olhar o caso da criança. Vamos marcar uma conversa.',
}

/** Nota da simulação: o que o bot de verdade faria em seguida (docs/roteiros.md). */
export const NOTA_DESFECHO: Record<Desfecho, string> = {
  marcar_reuniao: 'Na versão real, o bot oferece horários com o advogado.',
  desqualificado: 'Na versão real, a conversa termina aqui e o motivo fica registrado no CRM.',
  orientar_empresa: 'Na versão real, a conversa termina aqui com a orientação acima.',
  encaminhar_humano: 'Na versão real, a conversa passa para uma pessoa do escritório.',
}

export const ERRO =
  'Algo deu errado com esta resposta. Toque em "Voltar uma resposta" e tente de novo.'

/* ---------------------------- Painel do CRM ---------------------------- */

export const PAINEL = {
  titulo: 'O que o CRM receberia',
  fluxo: 'Fluxo',
  passo: 'Passo do roteiro',
  respostas: 'Respostas coletadas',
  semRespostas: 'Nenhuma ainda',
  desfecho: 'Desfecho',
  motivo: 'Motivo',
  tags: 'Tags',
  retorno: 'retorno_em_dias',
  periodoDeGraca: 'Período de graça',
  emAndamento: 'Em andamento',
  nenhum: '—',
  versaoRegras: 'Versão das regras',
  nadaSalvo: 'Nada é salvo nem enviado. Os dados somem ao recarregar a página.',
}

export const BOTOES = {
  voltar: 'Voltar uma resposta',
  recomecar: 'Recomeçar',
  enviar: 'Enviar',
}
