/*
 * ============================================================================
 *  TEXTOS APROVADOS PELO DONO EM 09/12/2026.
 *  Exceções (seguem como estão, sem aprovação específica):
 *    - os de "não entendi" (NAO_ENTENDI, ESCOLHA_FLUXO, demissaoDeNovo, saidaAntesDeNovo,
 *      saidaAntesNaoSei, WHATSAPP.pedirNomeDeNovo), iguais aos da demo;
 *    - WHATSAPP.audioSemTranscricao, o 2º balão de WHATSAPP.pedirNome e
 *      WHATSAPP.agradecerNome, que não estavam na lista de 09/12 (confirmar com o dono).
 *  Recepção revista em 21/12 (dono): 1 balão só na chegada, perguntas abertas (sem lista
 *  numerada; a lista só aparece quando a Deyzi não entende), emojis 😊 e 🔒 e aviso LGPD curto.
 *  Mudou algum texto aprovado? Registre no docs/log-desenvolvimento.md.
 *
 *  A assistente se chama Deyzi e fala no feminino ("obrigada"). Sem referências religiosas.
 *  O nome do escritório NÃO fica aqui: vem da conta (canal_whatsapp.nome_escritorio; na
 *  demo, apps/demo-triagem/src/config.ts).
 *
 *  TODAS as mensagens que o bot manda estão neste arquivo: as da triagem (as mesmas
 *  da demo) e as que só existem no WhatsApp (áudio, foto, nome, erro), no fim.
 *  Público: mães e pessoas em situação vulnerável. Mensagens curtas (1 ou 2 frases
 *  por balão), linguagem simples e acolhedora, sem juridiquês, tratando por "você".
 *  Cada item é uma lista: cada texto vira um balão, enviados em sequência.
 *  Para revisar: altere só os textos entre aspas; os nomes à esquerda não mudam.
 *  Textos da simulação (botões e painel da demo) ficam em apps/demo-triagem/src/mensagens.ts.
 * ============================================================================
 */
import type { MotivoBpc, MotivoMaternidade, MotivoPlanejamento } from '@crmcore/regras'
import type { Fluxo } from './palavras-chave'

type Baloes = readonly string[]

/* --------------------------------- Início --------------------------------- */

/** Lista numerada do assunto: só aparece quando a Deyzi não entende a resposta aberta. */
export const OPCOES_FLUXO =
  '1 - salário-maternidade\n2 - BPC para criança autista\n3 - aposentadoria (planejamento)'

/** Cumprimento do 1º balão. Com o nome: "Oi, Maria! Sou a Deyzi, da ColaresJur 😊". */
export const saudacao = (nomeEscritorio: string, nome?: string | null) =>
  `Oi${nome ? `, ${nome}` : ''}! Sou a Deyzi, da ${nomeEscritorio} 😊`

/** Aviso de privacidade (LGPD). Mudou o texto? Troque também VERSAO_AVISO_LGPD. */
export const AVISO_LGPD = '🔒 Seus dados ficam em sigilo (LGPD).'

/** Versão do aviso acima, gravada no consentimento de cada conversa (prova LGPD). */
export const VERSAO_AVISO_LGPD = '2026-12-21.1'

export const PERGUNTA_ASSUNTO =
  'Posso te ajudar com salário-maternidade, BPC para criança autista ou aposentadoria. Qual desses é o seu caso?'

/** Junta cumprimento, texto e aviso LGPD num balão só (recepção de 21/12). */
export const balaoDeAbertura = (cumprimento: string, texto: string) =>
  `${cumprimento ? `${cumprimento} ` : ''}${texto}\n\n${AVISO_LGPD}`

/** 1ª mensagem: um balão com cumprimento, a pergunta do assunto e o aviso LGPD. */
export const inicio = (nomeEscritorio: string, nome?: string | null): Baloes => [
  balaoDeAbertura(saudacao(nomeEscritorio, nome), PERGUNTA_ASSUNTO),
]

export const ESCOLHA_FLUXO: Baloes = [
  `Não entendi bem 😅 Me responde com o número:\n${OPCOES_FLUXO}`,
]

/** Quando a pessoa escolhe o assunto: vai no mesmo balão da 1ª pergunta. */
export const BOAS_VINDAS: Record<Fluxo, Baloes> = {
  maternidade: ['Certo, salário-maternidade!'],
  bpc: ['Certo, BPC!'],
  // Roteiro de 16/12: conversa informal primeiro, sem extrato, sem preço e sem estimativa.
  planejamento: ['Certo, aposentadoria! São só 3 perguntas, sem documento.'],
}

/** Quando a 1ª mensagem já diz o assunto (anúncio): no lugar de BOAS_VINDAS, no 1º balão. */
export const INTRO_FLUXO: Record<Fluxo, string> = {
  maternidade: 'Vou te ajudar com o salário-maternidade.',
  bpc: 'Vou te ajudar com o BPC da criança.',
  planejamento: 'Vou te ajudar a planejar sua aposentadoria. São só 3 perguntas, sem documento.',
}

/* ------------------------- Planejamento previdenciário ------------------------- */

export const PLANEJAMENTO = {
  idade: ['Quantos anos você tem?'],
  tempoContribuicao: [
    'E mais ou menos quantos anos você já contribuiu para o INSS? Conta carteira assinada, carnê, MEI, tudo junto. Pode ser uma estimativa.',
  ],
  tempoNaoSabe: ['Sem problema, a equipe confere isso com você depois.'],
  servidorPublico: [
    'Última: você já trabalhou como servidor público (concursado em prefeitura, estado ou governo federal)?',
  ],
} satisfies Record<string, Baloes>

/* ---------------------------- Salário-maternidade ---------------------------- */

/** Listas numeradas das escolhas; o bot repete a lista quando não entende. */
export const LISTA = {
  situacao: '1 - estou grávida\n2 - meu filho já nasceu',
  atividade:
    '1 - era MEI\n2 - trabalhava por conta própria (autônoma)\n3 - trabalhava na roça\n4 - nenhuma dessas',
  demissao: '1 - ainda trabalho de carteira\n2 - era trabalho sem registro',
}

export const MATERNIDADE = {
  situacao: ['Você está grávida ou o bebê já nasceu?'],
  dataPrevistaParto: [
    'Que notícia boa! Qual é a data prevista para o parto?',
    'Ela fica no cartão da gestante. Pode mandar assim: 20/05/2027',
  ],
  dataPrevistaPartoRepetida: [
    'Sem problema. Dá uma olhadinha no cartão da gestante ou no último ultrassom.',
    'Se achar, me manda a data. Se não tiver, é só dizer "não sei".',
  ],
  mesesGestacao: ['Tudo bem! Com quantos meses de gravidez você está hoje?'],
  jaTrabalhouCarteira: ['Você já trabalhou de carteira assinada alguma vez?'],
  demissao: [
    'Qual foi a data da sua última saída de um emprego de carteira assinada? Pode mandar assim: 10/03/2025. Se ainda trabalha de carteira, ou se era sem registro, é só me dizer.',
  ],
  /** Variantes de "não entendi" do M4/M7 (data ou opção). */
  demissaoDeNovo: [
    [
      'Desculpe, não entendi.',
      'Pode mandar a data assim: 10/03/2025.\nSe ainda trabalha de carteira, responda 1.\nSe o trabalho era sem registro, responda 2.',
    ],
    [
      `Me responde com o número:\n${LISTA.demissao}`,
      'Ou mande a data da saída, assim: 10/03/2025. Se não lembrar, diga "não sei".',
    ],
  ],
  /** M7a: a saída informada no M7 foi no dia do nascimento ou depois. */
  trabalhavaNoNascimento: [
    'Entendi, essa saída foi depois do bebê nascer.',
    'Quando o bebê nasceu, você estava trabalhando de carteira assinada?',
  ],
  /** M7b */
  licencaPagaPelaEmpresa: ['Você tirou a licença-maternidade e recebeu normalmente pela empresa?'],
  /** M7c */
  saidaAntesDoNascimento: [
    'Certo. Então me conta: qual foi a data de saída do último emprego de carteira assinada antes do bebê nascer?',
    'Pode mandar assim: 10/03/2023',
  ],
  /** M7c: a data veio no dia do nascimento ou depois; o motor pede de novo. */
  saidaAntesDeNovo: [
    [
      'Essa data é do dia do nascimento ou depois dele.',
      'Aqui eu preciso da saída de um emprego de carteira de antes do bebê nascer. Pode mandar assim: 10/03/2023',
    ],
    [
      'Hum, essa data ainda não é de antes do nascimento.',
      'Olha na carteira de trabalho o emprego anterior a esse e me manda a data de saída dele.',
    ],
  ],
  /** M7c: "não sei". */
  saidaAntesNaoSei: [
    ['Sem problema. Se não lembrar o dia, pode mandar só o mês e o ano, assim: março de 2023.'],
    [
      'A data fica na carteira de trabalho ou no app Carteira de Trabalho Digital.',
      'Pode mandar só o mês e o ano, assim: março de 2023.',
    ],
  ],
  filhoAte5Anos: ['Seu filho ou sua filha tem até 5 anos de idade?'],
  dataNascimento: ['Qual é a data de nascimento do seu bebê?', 'Pode mandar assim: 15/03/2025'],
  atividadeSemCarteira: [
    'Durante a gravidez, você trabalhava por conta própria? Por exemplo: MEI, autônoma, na roça, ou nenhuma dessas.',
  ],
  recebeuSeguroDesemprego: ['Quando você saiu desse emprego, recebeu seguro-desemprego?'],
  anosCarteira: [
    'Somando todos os empregos de carteira assinada, quantos anos você trabalhou, mais ou menos?',
  ],
} satisfies Record<string, Baloes | readonly Baloes[]>

/* -------------------------------- BPC/LOAS -------------------------------- */

export const BPC = {
  b1Mae: ['Primeiro, quem mora com a criança: a mãe mora junto?'],
  b1Pai: ['E o pai?'],
  b1Padrasto: ['Tem padrasto ou madrasta morando junto?'],
  b1Irmaos: [
    'Quantos irmãos ou irmãs solteiros moram na mesma casa?',
    'Pode contar meio-irmãos também. Se não tiver, responda 0.',
  ],
  b1Outros: [
    'Mora mais alguém com vocês? Por exemplo avós ou tios.',
    'Essas pessoas não entram na conta do benefício, mas é bom eu saber.',
  ],
  rendaFamiliar: [
    'Somando tudo o que entra na casa por mês (salários, bicos, pensão, aposentadoria e também o Bolsa Família), quanto dá mais ou menos?',
    'Pode mandar só o número, assim: 1200',
  ],
  b2aTrabalho: [
    'Tudo bem, vamos por partes.',
    'Alguém da casa trabalha, faz bico ou tem algum ganho?',
  ],
  b2aTrabalhoValor: ['Quanto essa pessoa ganha por mês, mais ou menos?'],
  b2aTrabalhoValorOutro: ['E quanto essa outra pessoa ganha por mês?'],
  b2aMaisTrabalho: ['Mais alguém da casa trabalha ou faz bico?'],
  b2aBeneficio: ['Alguém da casa recebe aposentadoria, pensão, Bolsa Família ou outro benefício?'],
  b2aBeneficioValor: ['Quanto é por mês?'],
  b2aBeneficioValorOutro: ['E quanto é esse outro, por mês?'],
  b2aMaisBeneficio: ['Mais alguém recebe algum benefício ou pensão?'],
  recebeBolsaFamilia: ['Alguém da casa recebe Bolsa Família?'],
  temLaudo: ['A criança já tem diagnóstico ou laudo médico de autismo?'],
} satisfies Record<string, Baloes | string>

/* ------------------------- Quando o bot não entende ------------------------- */

/**
 * Cada item é uma lista de variantes (cada variante = balões). A 1ª vai na primeira vez
 * que o bot não entende; depois as outras se alternam, para nunca repetir a mesma frase
 * em seguida. Na 2ª vez, sim/não e escolhas viram opções numeradas.
 */
const SIM_NAO_NUMERADO = 'Me responde com o número:\n1 - sim\n2 - não'

export const NAO_ENTENDI = {
  simNao: [
    ['Desculpe, não entendi. Pode me responder só com sim ou não?'],
    [SIM_NAO_NUMERADO],
    ['Ainda não consegui entender. Responda só 1 para sim ou 2 para não.'],
  ],
  naoSeiSimNao: [
    ['Tudo bem não ter certeza. Me diga o que você acha: sim ou não?'],
    [SIM_NAO_NUMERADO],
    ['Se ficar na dúvida, escolha o que parece mais certo: 1 para sim ou 2 para não.'],
  ],
  data: [
    ['Desculpe, não entendi a data. Pode mandar assim: 15/03/2025?'],
    ['Pode mandar o dia, o mês e o ano com números, separados por barra. Exemplo: 05/11/2024'],
    ['Se não lembrar o dia, pode mandar só o mês e o ano. Exemplo: março de 2025'],
  ],
  dataFutura: [
    ['Essa data ainda não chegou. Pode conferir e mandar de novo? Exemplo: 15/03/2025'],
    ['Hmm, essa data fica no futuro. Confere de novo, por favor? Exemplo: 05/11/2024'],
  ],
  partoPassado: [
    ['Essa data já passou. Pode conferir a data prevista do parto? Exemplo: 20/05/2027'],
    ['Essa data fica no passado. Se não souber a data prevista, pode dizer "não sei".'],
  ],
  valor: [
    ['Desculpe, não entendi o valor. Pode mandar só o número, assim: 1200'],
    ['Escreva só o valor em reais, com números. Exemplo: 850'],
    ['Se não souber o valor certinho, mande um valor aproximado ou diga "não sei".'],
  ],
  meses: [
    ['Desculpe, não entendi. Me diga só o número de meses, de 0 a 9. Exemplo: 4'],
    ['Me manda só um número de 0 a 9. Se for menos de 1 mês, mande 0.'],
  ],
  anos: [
    ['Desculpe, não entendi. Me diga só o número de anos. Exemplo: 6'],
    ['Pode ser um número aproximado, só com algarismos. Exemplo: 12'],
  ],
  idade: [
    ['Desculpe, não entendi. Me diga só a sua idade em anos. Exemplo: 54'],
    ['Me manda só o número da sua idade, com algarismos. Exemplo: 47'],
  ],
  tempoContribuicao: [
    ['Desculpe, não entendi. Me diga só o número de anos, mesmo que aproximado. Exemplo: 25'],
    ['Pode ser um chute, só com algarismos. Se não tiver ideia, responda "não sei".'],
  ],
  irmaos: [
    ['Desculpe, não entendi. Me diga só quantos são. Exemplo: 2 (ou 0, se não tiver)'],
    ['Me manda só o número de irmãos e irmãs solteiros na casa. Se não tiver nenhum, mande 0.'],
  ],
  naoSeiNumero: [
    ['Tudo bem não saber certinho. Me diga um número aproximado.'],
    ['Pode chutar um número, a equipe confirma depois com você.'],
  ],
  // As duas primeiras vêm com a lista numerada logo abaixo (a pergunta foi aberta, sem números).
  escolha: [
    ['Não entendi bem 😅 Me responde com o número:'],
    ['Vou repetir as opções. Me responde só com o número:'],
    ['Ainda não consegui entender. Pode mandar só o número? Por exemplo: 1'],
  ],
} satisfies Record<string, readonly Baloes[]>

/** Data com só mês e ano: o bot avisa que vai considerar o dia 1. */
export function avisoDia1(mesAno: string): string {
  return `Anotei 1º de ${mesAno}, porque você não disse o dia. Depois a equipe confirma com você.`
}

/* -------------------------------- Desfechos -------------------------------- */

export const REUNIAO = 'Vou passar o seu contato para o advogado marcar um horário com você.'
const HUMANO = 'Uma pessoa da nossa equipe vai continuar com você aqui mesmo, tá bom?'

export const DESFECHO_MATERNIDADE: Record<MotivoMaternidade, Baloes> = {
  sem_carteira_guia_inss: [
    'Obrigada por responder!',
    'Mesmo sem carteira assinada, pode haver um caminho pagando uma guia do INSS.',
    REUNIAO,
  ],
  sem_carteira_atividade_propria: ['Obrigada por responder!', REUNIAO],
  sem_qualidade_segurada: [
    'Obrigada por me contar tudo isso.',
    'Pelo que você falou, quando o bebê nasceu você não tinha vínculo com o INSS: não trabalhava de carteira nem pagava o INSS por conta própria.',
    'Por isso, infelizmente, não dá para pedir o salário-maternidade desta vez.',
    'Uma dica importante: numa próxima gravidez, se você pagar a guia do INSS como contribuinte facultativa antes do parto, já garante o direito ao benefício.',
    'Se quiser saber como pagar essa guia, é só me chamar.',
  ],
  periodo_de_graca: [
    'Obrigada por responder! Pelas datas que você contou, vale a pena o advogado olhar o seu caso.',
    REUNIAO,
  ],
  fora_do_periodo_de_graca: [
    'Obrigada por responder. Pelas datas que você contou, já passou muito tempo desde a sua última carteira assinada.',
    'Por isso, infelizmente, não dá para pedir o salário-maternidade agora.',
    'Se alguma data estiver diferente, é só me chamar de novo.',
  ],
  demissao_nao_informada: [
    'Obrigada por responder. Sem a data da sua última saída de um emprego de carteira, não consigo seguir agora.',
    'Essa data fica na carteira de trabalho ou no app Carteira de Trabalho Digital. Quando tiver, é só me chamar.',
  ],
  trabalho_sem_registro: [
    'Obrigada por responder. Quando o trabalho é sem registro na carteira, esse pedido infelizmente não costuma dar certo.',
    'Se você teve algum emprego de carteira assinada, me chama de novo.',
  ],
  ainda_empregada: [
    'Obrigada por responder. Como você ainda trabalha de carteira assinada, quem paga o salário-maternidade é a própria empresa.',
    'Se a empresa não pagar, me chama que a gente te ajuda.',
  ],
  gestante_ainda_empregada: [
    'Que bom que você está trabalhando! Nesse caso, quem paga o salário-maternidade é a própria empresa, quando o bebê nascer.',
    'Se a empresa não pagar, me chama que a gente te ajuda.',
  ],
  gestante_sem_data_demissao: ['Obrigada por responder!', HUMANO],
  filho_acima_de_5_anos: [
    'Obrigada por responder. O salário-maternidade só pode ser pedido até 5 anos depois do nascimento.',
    'Por isso, infelizmente, não dá para pedir agora. Se precisar de outra ajuda, é só chamar.',
  ],
  licenca_ja_recebida: [
    'Obrigada por me contar.',
    'Como você tirou a licença e a empresa pagou, o salário-maternidade deste bebê já foi recebido. Ele é pago uma vez só por nascimento.',
    'Por isso não há o que pedir agora. Se precisar de outra ajuda, é só chamar.',
  ],
  licenca_nao_paga: [
    'Obrigada por me contar! Se você estava de carteira e não recebeu a licença, vale a pena o advogado olhar o seu caso.',
    REUNIAO,
  ],
  demissao_apos_fato_gerador: [
    'Obrigada por responder! O seu caso precisa de uma olhada com mais calma.',
    HUMANO,
  ],
}

export const DESFECHO_PLANEJAMENTO: Record<MotivoPlanejamento, Baloes> = {
  // Revisto em 18/12 (dono): um balão curto que já chama para marcar. O bot põe o primeiro
  // nome ("Obrigada, Maria!") quando sabe; com a agenda conectada, vira a oferta de horários.
  planejamento_previdenciario: [
    'Obrigada! O próximo passo é uma conversa gratuita com o nosso advogado, por vídeo. Qual o melhor dia e horário pra você?',
  ],
}

export const DESFECHO_BPC: Record<MotivoBpc, Baloes> = {
  renda_acima_do_limite: [
    'Obrigada por responder. Pela renda da casa e pelo número de pessoas, o benefício infelizmente não pode ser pedido agora.',
    'A regra do governo é bem apertada. Se a renda da casa diminuir, me chama de novo.',
  ],
  renda_desconhecida: [
    'Obrigada por responder! Para entender a renda da casa com calma, vou chamar alguém da equipe.',
    HUMANO,
  ],
  sem_laudo: [
    'Obrigada por responder. Para pedir o benefício, a criança precisa de um laudo médico.',
    'Procure o posto de saúde ou o CAPS da sua cidade para fazer a avaliação.',
    'Daqui a uns 2 meses a gente volta a falar com você para seguir com o pedido, já com o laudo em mãos, combinado?',
  ],
  renda_dentro_do_limite_com_laudo: [
    'Obrigada por responder! Vale a pena o advogado olhar o caso da criança.',
    REUNIAO,
  ],
}

/* ------------------------------ Só no WhatsApp ------------------------------ */

export const WHATSAPP = {
  /** O nome do perfil do WhatsApp não serve (vazio, só número ou emoji): o bot pergunta. */
  pedirNome: (nomeEscritorio: string): Baloes => [
    `${saudacao(nomeEscritorio)} Como posso te chamar?`,
  ],
  /** A resposta ao pedido de nome não parece um nome. */
  pedirNomeDeNovo: ['Desculpe, não entendi. Me diga só o seu nome, por favor. Exemplo: Maria'],
  /** Começo do balão depois que a pessoa diz o nome (no lugar da saudação do início). */
  agradecerNome: (nome: string) => `Prazer, ${nome}!`,
  /** Áudio recebido sem a transcrição ligada (sem chave do Groq). */
  audioSemTranscricao: [
    'Por enquanto eu ainda não consigo ouvir áudios.',
    'Pode me mandar a resposta escrita, por favor?',
  ],
  /** Áudio que não deu para transcrever (ruído, muito curto, falha). */
  audioNaoEntendido: ['Não consegui ouvir bem o seu áudio. Pode mandar de novo ou escrever?'],
  /** Foto, documento ou outro arquivo sem texto. */
  midiaRecebida: [
    'Recebi o arquivo, obrigada! A equipe vai olhar depois. Agora me responde a pergunta, por favor.',
  ],
  /** Planejamento: a pessoa responde o dia e o horário; a equipe confirma (sem agenda conectada). */
  depoisDoPlanejamento: ['Anotado! A equipe confirma o horário com você aqui. 😊'],
  /** Primeira mensagem depois do desfecho: a conversa passa para a equipe. */
  depoisDoDesfecho: [
    'Recebi sua mensagem! Uma pessoa da equipe vai te responder aqui assim que puder.',
  ],
  /** Falha do sistema no meio da conversa: a conversa passa para a equipe. */
  erroInterno: ['Tive um probleminha aqui. Uma pessoa da equipe vai continuar com você em breve.'],
}

/* ---------------------------------- Agenda ---------------------------------- */

/**
 * Agenda do advogado (E12, 16/12): com a agenda conectada, o desfecho "marcar reunião" troca o
 * aviso de contato pela frase chamativa e pelos horários livres.
 */
export const AGENDA = {
  chamativa: {
    maternidade: 'Você pode ter direito ao salário-maternidade!',
    bpc: 'A criança pode ter direito ao BPC/LOAS!',
    planejamento: 'Dá para planejar a sua aposentadoria pela regra mais vantajosa para você.',
  } satisfies Record<Fluxo, string>,
  oferta: (nomeAdvogado: string) =>
    `Quer marcar uma conversa online e gratuita com ${nomeAdvogado}, pelo Google Meet? É só responder o dia e a hora (ou o número):`,
  nenhum: 'nenhum desses horários serve',
  semHorario: [
    'Sem problema! Vou passar seu contato para a equipe combinar outro horário com você.',
  ],
  ocupado: ['Esse horário acabou de ser preenchido. Veja os que ainda estão livres:'],
  ocupadoSemOutros: ['Esse horário acabou de ser preenchido.'],
  pedirEmail: [
    'Ótimo! Qual é o seu e-mail? Vou te mandar o convite da reunião por lá. Se não tiver, é só responder "não tenho".',
  ],
  emailNaoEntendi: [
    'Não consegui entender o e-mail. Me manda só o endereço, por exemplo: maria@gmail.com. Se não tiver, responda "não tenho".',
  ],
  confirmada: (quando: string, link: string | null, comEmail = false): Baloes => [
    `Pronto, reunião marcada para ${quando}, online pelo Google Meet!`,
    ...(link ? [`Link da reunião: ${link}`] : []),
    ...(comEmail ? ['Também te mandei o convite por e-mail.'] : []),
    link
      ? 'É só entrar pelo link no horário marcado. Até lá!'
      : 'A equipe te manda o link da reunião por aqui antes do horário. Até lá!',
  ],
  naoEntendi: 'Desculpe, não entendi. Me responde só com o número do horário:',
}
