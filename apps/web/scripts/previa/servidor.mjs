// Prévia local do frontend (docs/frontend.md, "Prévia local"): finge o Supabase (auth) e a API v1
// com dados de exemplo e passa o resto para o next dev na porta 3001. Só para conferir telas:
// nunca aponta para banco de verdade e não tem dado real. Endpoint sem dado aparece no log como
// "SEM FIXTURE" e responde lista vazia.
import http from 'node:http'
const NEXT = 'http://127.0.0.1:3001'
const agora = new Date('2026-12-18T15:20:00-03:00')
const iso = (h, d = 0) => new Date(agora.getTime() + d * 864e5 + h * 36e5).toISOString()
const pag = (data) => ({ data, meta: { page: 1, limit: 50, total: data.length, totalPages: 1 } })

// Processo de exemplo (andamento pelo DataJud + publicações do DJEN).
const processo = {
  id: 'pr1',
  numero: '10098762220264013200',
  tribunal: 'TRF1',
  orgao: 'JEF de Manaus',
  classe: 'Juizado Especial Cível',
  assunto: 'BPC · deficiência',
  dataAjuizamento: '2026-09-04',
  consultarAgora: false,
  consultadoEm: iso(-8),
  atualizadoNaFonteEm: iso(-8),
  ultimoErroConsulta: null,
  criadoEm: iso(-24 * 110),
  negocio: {
    id: 'n1',
    status: 'aberto',
    servico: { id: 'b2', nome: 'BPC · criança autista' },
    etapa: { id: 'e3', nome: 'Qualificado', tipo: 'aberta' },
  },
  contato: { id: 'ct2', nome: 'Ana Ribeiro' },
}
const movimentacoes = [
  ['m1', '2026-09-04T12:00:00Z', 'Distribuição', 'tipo de distribuição: sorteio'],
  ['m2', '2026-09-20T12:00:00Z', 'Expedição de citação', null],
  ['m3', '2026-11-14T13:00:00Z', 'Realização de perícia', null],
  [
    'm4',
    '2026-12-02T15:00:00Z',
    'Juntada de laudo pericial',
    'Perito confirmou o diagnóstico e a necessidade de apoio contínuo.',
  ],
  [
    'm5',
    '2026-12-18T12:00:00Z',
    'Julgado procedente o pedido',
    'Sentença com resolução do mérito.',
  ],
].map(([id, dataHora, nome, complemento]) => ({ id, dataHora, codigo: null, nome, complemento }))
const publicacoesDoProcesso = [
  {
    id: 'p2',
    fontes: ['djen'],
    disponibilizadaEm: iso(0).slice(0, 10),
    tribunal: 'TRF1',
    orgao: 'JEF de Manaus',
    tipoComunicacao: 'Intimação',
    tipoDocumento: 'Sentença',
    texto:
      'Julgo procedente o pedido para condenar o INSS a conceder o benefício assistencial à parte autora desde a data do requerimento administrativo (12/03/2026), com pagamento dos atrasados.',
    link: 'https://comunica.pje.jus.br/',
    lidaEm: null,
  },
  {
    id: 'p9',
    fontes: ['djen'],
    disponibilizadaEm: '2026-10-20',
    tribunal: 'TRF1',
    orgao: 'JEF de Manaus',
    tipoComunicacao: 'Intimação',
    tipoDocumento: 'Ato ordinatório',
    texto: 'Perícia médica designada para 14/11/2026, às 9h, na sede do Juizado.',
    link: null,
    lidaEm: '2026-10-20T15:00:00Z',
  },
]

// Publicações (DJEN): processos, nomes e textos de exemplo.
const advogado = { id: 'adv1', nome: 'Antonio Colares', oab: '10728', uf: 'AM' }
const publicacoes = [
  [
    'p1',
    'TJAM',
    'Intimação',
    'Despacho',
    0,
    '06012341120268040001',
    '2ª Vara Cível de Manaus',
    'Procedimento Comum Cível',
    'PROCESSO: 0601234-11.2026.8.04.0001 — CLASSE: Procedimento Comum Cível.\n\nDESPACHO: Fica a parte autora intimada para, no prazo de 15 (quinze) dias, manifestar-se sobre a contestação apresentada pelo réu, especialmente quanto às preliminares arguidas.\n\nManaus, 26 de dezembro de 2026.',
    null,
  ],
  [
    'p2',
    'TRF1',
    'Intimação',
    'Sentença',
    0,
    '10098762220264013200',
    'JEF de Manaus',
    'Procedimento do Juizado Especial Cível',
    'Julgo procedente o pedido para condenar o INSS a conceder o benefício assistencial à parte autora desde a data do requerimento administrativo.',
    { id: 'n1', contato: { id: 'ct2', nome: 'Ana Ribeiro' }, servico: { id: 'b2', nome: 'BPC' } },
  ],
  [
    'p3',
    'TJAM',
    'Intimação',
    'Decisão',
    1,
    '06055553320268040001',
    '1ª Vara da Fazenda',
    'Procedimento Comum Cível',
    'Defiro o pedido de tutela de urgência. Intime-se a parte requerida para cumprimento no prazo de 10 dias.',
    {
      id: 'n2',
      contato: { id: 'ct3', nome: 'Carla Mendes' },
      servico: { id: 'b1', nome: 'Maternidade' },
    },
  ],
  [
    'p4',
    'TRF1',
    'Edital',
    null,
    4,
    '10043214420264013200',
    'Turma Recursal',
    'Recurso Inominado',
    'Pauta de julgamento da sessão virtual com início em 12/01/2027.',
    null,
  ],
].map(
  (
    [
      id,
      tribunal,
      tipoComunicacao,
      tipoDocumento,
      diasAtras,
      numero,
      orgao,
      classe,
      texto,
      negocio,
    ],
    i,
  ) => ({
    id,
    fontes: ['djen'],
    disponibilizadaEm: iso(0, -diasAtras).slice(0, 10),
    numeroProcesso: numero,
    tribunal,
    orgao,
    tipoComunicacao,
    tipoDocumento,
    classe,
    meio: 'Diário de Justiça Eletrônico Nacional',
    link: 'https://comunica.pje.jus.br/',
    texto,
    lidaEm: i === 3 ? iso(-20) : null,
    criadoEm: iso(-1),
    advogado,
    lidaPorUsuario: null,
    processo: negocio ? { id: `pr${i}`, numero, negocio } : null,
  }),
)
const U = { id: 'u1', nome: 'Antonio Colares', email: 'antonio@exemplo.com', papel: 'dono' }
const CONTA = {
  id: 'c1',
  nome: 'ColaresJur',
  slug: 'colaresjur',
  plano: 'interno',
  fusoHorario: 'America/Sao_Paulo',
  logo: null,
  corMarca: null,
  criadoEm: iso(-900),
}
const nomes = [
  ['Maria Souza', 'whatsapp', 'humano', 'reuniao', 'Quero saber da aposentadoria'],
  ['João Lima', 'whatsapp', 'humano', 'humano', 'Mandei o laudo agora há pouco'],
  ['Carla Mendes', 'instagram', 'bot', 'em_andamento', 'Tenho 31 semanas'],
  ['Paulo Reis', 'facebook', 'bot', 'em_andamento', 'oi, vi o anúncio'],
  ['Rita Alves', 'whatsapp', 'encerrada', 'desqualificado', 'Obrigada!'],
  ['Lúcia Prado', 'whatsapp', 'humano', 'reuniao', 'Pode ser segunda?'],
  ['Bruno Dias', 'instagram', 'bot', 'em_andamento', 'Trabalhei 20 anos'],
]
const conversas = nomes.map(([n, c, s, d, u], i) => ({
  id: 'cv' + i,
  contatoId: 'ct' + i,
  canal: c,
  numeroWhatsapp: c === 'whatsapp' ? '559298123456' + i : null,
  ultimaDoClienteEm: i === 3 ? null : iso(-i),
  reuniaoEm: d === 'reuniao' ? iso(i ? 18 + i * 2 : 1.7) : null,
  status: s,
  assumidaPor: s === 'humano' && i !== 1 ? 'u1' : null,
  assumidaEm: null,
  encerradaEm: null,
  criadoEm: iso(-30 - i),
  contatoNome: n,
  assumidaPorNome: s === 'humano' && i !== 1 ? 'Antonio Colares' : null,
  ultimaConteudo: u,
  ultimaTipo: 'texto',
  ultimaAutor: i === 3 ? 'bot' : 'cliente',
  ultimaEm: iso(-i * 1.3),
  triagemId: 't' + i,
  triagemRoteiro: i % 2 ? 'bpc' : 'planejamento',
  triagemEtapa: 'P3',
  triagemDesfecho: d,
}))
const msgs = [
  ['cliente', 'Olá! Quero saber da aposentadoria', -2],
  [
    'bot',
    'Oi, Maria! Eu sou a Deyzi, assistente virtual da ColaresJur. Vou te fazer 3 perguntas rápidas.',
    -1.98,
  ],
  ['cliente', 'Tenho 52 anos e uns 28 de carteira', -1.9],
  [
    'bot',
    'Obrigada, Maria! O próximo passo é uma conversa gratuita com o nosso advogado, por vídeo. Qual o melhor dia e horário pra você?',
    -1.88,
  ],
  ['humano', 'Oi, Maria! Aqui é o Antonio. Te mandei o link da reunião de quarta às 9h.', -0.5],
  ['cliente', 'Perfeito, obrigada!', -0.4],
]
  .reverse()
  .map(([a, t, h], i) => ({
    id: 'm' + i,
    autor: a,
    tipo: 'texto',
    conteudo: t,
    midiaCaminho: null,
    criadoEm: iso(h),
  }))
const tarefas = [
  ['Reunião: Maria Souza e ColaresJur', 18, false, 'ct0', 'reuniao'],
  ['Pedir laudo ao João Lima', -1, false, 'ct1'],
  ['Ligar para Carla Mendes', 2, false, 'ct2'],
  ['Montar contrato da Maria Souza', 1.5, false, 'ct0'],
  ['Conferir CNIS da Rita Alves', -6, true, 'ct4'],
].map(([t, h, c, ct, tp], i) => ({
  id: 'a' + i,
  tipo: tp ?? 'tarefa',
  titulo: t,
  descricao: tp ? 'https://meet.google.com/abc-defg-hij' : null,
  contatoId: ct,
  negocioId: null,
  dataVencimento: iso(h),
  concluida: c,
  concluidaEm: c ? iso(-6) : null,
  resultado: null,
  criadoPor: 'u1',
  criadoEm: iso(-48),
  atualizadoEm: iso(-1),
  contato: {
    id: ct,
    nome:
      ['Maria Souza', 'João Lima', 'Carla Mendes', 'Maria Souza', 'Rita Alves'][
        Number(ct.slice(2))
      ] ?? 'Cliente',
  },
  negocio: null,
  autor: { id: 'u1', nome: 'Antonio Colares' },
}))
const reunioes = [
  [-6.33, 'Maria Souza', 'Bot'],
  [-4.8, 'João Lima', 'Antonio Colares'],
  [-1.33, 'Carla Mendes', 'Bot'],
  [24 * 4, 'Sérgio Nunes', 'Bot'],
  [24 * -2, 'Davi Rocha', 'Bot'],
  [24 * -4, 'Inês Faria', 'Antonio Colares'],
  [24 * -11, 'Bruno Dias', 'Bot'],
  [24 * 3 + 2, 'Lúcia Prado', 'Bot'],
  [24 * -9, 'Paulo Reis', 'Antonio Colares'],
].map(([h, n, a], i) => ({
  id: 'r' + i,
  titulo: 'Reunião: ' + n,
  dataVencimento: iso(h),
  concluida: false,
  contato: { id: 'ct' + i, nome: n },
  negocio: { servico: { nome: ['Planejamento', 'BPC/LOAS', 'Salário-maternidade'][i % 3] } },
  autor: { nome: a },
  descricao: 'Link: https://meet.google.com/abc-defg-hij',
}))
const etapas = [
  ['Triagem pelo bot', 'aberta'],
  ['Com a equipe', 'aberta'],
  ['Qualificado', 'aberta'],
  ['Reunião agendada', 'aberta'],
  ['Contrato enviado', 'aberta'],
  ['Contrato assinado', 'ganha'],
  ['Desqualificado', 'perdida'],
  ['Não fechou', 'perdida'],
].map(([n, t], i) => ({ id: 'e' + i, pipelineId: 'p1', nome: n, tipo: t, ordem: i, cor: null }))
const servicos = [
  { id: 's1', nome: 'Planejamento', cor: '#7c3aed', ativo: true, ordem: 0 },
  { id: 's2', nome: 'BPC/LOAS', cor: '#0f766e', ativo: true, ordem: 1 },
  { id: 's3', nome: 'Salário-maternidade', cor: '#be185d', ativo: true, ordem: 2 },
]
const negocios = nomes
  .slice(0, 1)
  .concat(nomes.slice(1))
  .concat([['Edna Costa'], ['Caio Moura'], ['Vera Lopes'], ['Hugo Vieira']])
  .map(([n], i) => ({
    id: 'n' + i,
    pipelineId: 'p1',
    valor: i % 3 ? 2000 : 300,
    moeda: 'BRL',
    dataFechamentoPrevista: null,
    status: i === 10 ? 'ganho' : 'aberto',
    motivoPerda: null,
    observacoes: null,
    responsavelId: 'u1',
    criadoPor: 'u1',
    criadoEm: iso(-24 * i),
    atualizadoEm: iso(-i),
    contato: { id: 'ct' + i, nome: n },
    empresa: null,
    servico: servicos[i % 3],
    etapa: i === 10 ? etapas[5] : etapas[i ? i % 5 : 3],
  }))
const q0 = (q, k) => q.get(k) ?? ''

// Assinatura (E9): envios do cliente, modelos, prévia e as páginas públicas (/a/<passo>).
const linhaEnvio = (pares) =>
  pares.map(([tipo, h, texto, detalhe = null]) => ({ tipo, em: iso(h), texto, detalhe }))
const envioContrato = {
  id: 'as1',
  negocioId: 'n1',
  contatoId: 'ct1',
  titulo: 'Contrato de honorários',
  tipo: 'contrato',
  signatario: 'Maria Souza',
  status: 'aguardando_escritorio',
  rotulo: { texto: 'Falta o escritório', tom: 'marca' },
  exigeEscritorio: true,
  opcoes: { whatsapp: true, email: true, selfie: true, localizacao: true, govbr: false },
  codigoVerificacao: 'CJ-7K4Q-92XM',
  expiraEm: iso(24 * 7 - 2),
  criadoEm: iso(-2),
  assinadoEm: null,
  escritorioAssinouEm: null,
  linkVerificacao: 'https://crm.colaresjur.com.br/verificar?codigo=CJ-7K4Q-92XM',
  linha: linhaEnvio([
    ['enviado', -2, 'Enviado pelo WhatsApp', 'WhatsApp'],
    ['aberto', -1.78, 'Link aberto · Android 14 · Chrome 131'],
    ['codigo_validado', -1.77, 'Código confirmado (WhatsApp)', 'WhatsApp'],
    ['selfie', -1.75, 'Selfie registrada'],
    ['concluido', -1.73, 'Assinado · IP 189.xx.xx.24 · Manaus, AM', 'Manaus, AM'],
  ]),
}
const envios = [
  envioContrato,
  {
    ...envioContrato,
    id: 'as2',
    titulo: 'Procuração',
    tipo: 'procuracao',
    status: 'assinado',
    rotulo: { texto: 'Assinado', tom: 'ok' },
    exigeEscritorio: false,
  },
  {
    ...envioContrato,
    id: 'as3',
    titulo: 'Declaração de hipossuficiência',
    tipo: 'declaracao',
    status: 'enviado',
    rotulo: { texto: 'Aguardando cliente', tom: 'alerta' },
    exigeEscritorio: false,
    linha: linhaEnvio([['enviado', -1, 'Enviado pelo WhatsApp', 'WhatsApp']]),
  },
]
const modelosAssinatura = [
  ['contrato', 'Contrato de honorários', true, 2],
  ['procuracao', 'Procuração', false, 0],
  ['declaracao', 'Declaração de hipossuficiência', false, 0],
].map(([tipo, nome, exigeEscritorio, versao]) => ({
  tipo,
  nome,
  exigeEscritorio,
  versao,
  padrao: versao === 0,
  conteudo: `CONTRATANTE: {nome}, CPF {cpf}, residente em {endereco}.\n\nCONTRATADO: {escritorio}.\n\n1. Objeto. Serviços de advocacia para requerer o benefício de {beneficio}.\n\n2. Honorários: {honorarios}.\n\n{cidade}, {data}.`,
}))
function apiAssinatura(p, q) {
  if (p === '/assinaturas/modelos')
    return {
      data: modelosAssinatura,
      config: { chave: true, email: true, whatsapp: true, dominio: true },
    }
  if (p === '/assinaturas/previa')
    return {
      titulo: 'Contrato de honorários',
      texto:
        'CONTRATANTE: Maria Souza, CPF •••.482.317-••, residente em ____________________.\n\nCONTRATADO: ColaresJur Advocacia.\n\n1. Objeto. Serviços de advocacia para requerer o benefício de Aposentadoria por idade.',
      faltando: q.get('tipo') === 'contrato' ? [] : [],
      exigeEscritorio: q.get('tipo') === 'contrato',
      padrao: false,
      preenchidos: ['nome', 'cpf', 'beneficio'],
      contato: { nome: 'Maria Souza', whatsapp: '5592981234567', email: 'maria.souza@exemplo.com' },
      emailConfigurado: true,
      whatsappConfigurado: true,
    }
  if (p === '/assinaturas/envelopes') return { data: envios }
  const m = p.match(/^\/assinaturas\/envelopes\/([^/]+)$/)
  if (m) return envios.find((e) => e.id === m[1]) ?? envioContrato
  return null
}
function estadoAssinatura(passo) {
  const passos = ['ler', 'codigo', 'selfie', 'nome', 'revisar']
  const pronto = passo === 'pronto' || passo === 'pronto-final'
  return {
    escritorio: { nome: 'ColaresJur', sigla: 'CJ', cor: '#7c3aed', logo: null },
    documento: { titulo: 'Contrato de honorários' },
    signatario: { nome: 'Maria Souza' },
    passo: pronto ? 'pronto' : passo,
    passos,
    opcoes: { whatsapp: true, email: true, selfie: true, localizacao: true, govbr: false },
    destino: { whatsapp: '(92) •••••-4471', email: 'ma•••@exemplo.com' },
    emailDisponivel: true,
    codigo: { enviadoEm: iso(0), esperaS: 42, canal: 'whatsapp' },
    resumo: { codigo: 'WhatsApp', selfie: true, local: 'Manaus, AM', nome: 'Maria Souza' },
    assinadoEm: '2026-12-27T14:18:00Z',
    codigoVerificacao: pronto ? 'CJ-7K4Q-92XM' : null,
    pdfAssinado: passo !== 'pronto',
  }
}

function api(p, q, metodo) {
  const assinatura = apiAssinatura(p, q)
  if (assinatura) return assinatura
  if (p === '/auth/me') return { usuario: U, conta: CONTA, permissoes: {} }
  if (p === '/conta') return CONTA
  if (p === '/membros')
    return {
      data: [
        { ...U, ativo: true, sistema: false },
        {
          id: 'u2',
          nome: 'Ana Ribeiro',
          email: 'ana@x',
          papel: 'membro',
          ativo: true,
          sistema: false,
        },
        { id: 'bot', nome: 'Bot', email: 'bot@x', papel: 'membro', ativo: true, sistema: true },
      ],
    }
  if (p === '/servicos') return pag(servicos)
  if (p === '/pipelines')
    return pag([
      { id: 'p1', nome: 'Previdenciário', padrao: true, ordem: 0, arquivado: false, etapas },
    ])
  if (p === '/atividades') {
    let t = tarefas
    if (q.get('vencimento') === 'atrasadas')
      t = t.filter((x) => !x.concluida && new Date(x.dataVencimento) < agora)
    return pag(t)
  }
  if (p === '/atendimento/conversas/contagem')
    return { aguardando: { whatsapp: 1, instagram: 0, facebook: 0 } }
  if (p === '/atendimento/conversas') {
    let c = conversas
    const s = q.get('status')
    if (s) c = c.filter((x) => x.status === s)
    if (q.get('aguardando')) c = c.filter((x) => x.status === 'humano' && !x.assumidaPor)
    return pag(c)
  }
  let m = p.match(/^\/atendimento\/conversas\/([^/]+)\/mensagens$/)
  if (m) return pag(msgs)
  m = p.match(/^\/atendimento\/conversas\/([^/]+)$/)
  if (m) {
    const c = conversas.find((x) => x.id === m[1]) ?? conversas[0]
    return {
      ...c,
      triagem: {
        id: 't0',
        roteiro: 'planejamento',
        versaoRegras: '0.6.0',
        etapaAtual: 'P3',
        campos: { idade: '52 anos', tempoContribuicaoEstimado: '28 anos', servidorPublico: false },
        desfecho: c.triagemDesfecho,
        motivoDesfecho: 'planejamento_previdenciario',
        concluidaEm: iso(-1.8),
        negocioId: 'n0',
        servico: servicos[0],
        criadoEm: iso(-2),
      },
      followUp: null,
      consentimento: {
        id: 'k',
        finalidade: 'triagem',
        versaoTexto: '1',
        aceitoEm: iso(-2),
        revogadoEm: null,
      },
    }
  }
  if (p === '/atendimento/modo') return { modo: 'manual' }
  if (p === '/atendimento/textos') return { data: [] }
  if (p === '/atendimento/follow-up') return { data: [] }
  if (p === '/agenda/eventos') {
    const de = new Date(q.get('de')),
      ate = new Date(q.get('ate'))
    return {
      reunioes: reunioes.filter(
        (r) => new Date(r.dataVencimento) >= de && new Date(r.dataVencimento) < ate,
      ),
      google: [
        {
          id: 'g1',
          titulo: 'Audiência TRF',
          inicio: iso(24 * -15 + 1),
          fim: iso(24 * -15 + 2),
          diaInteiro: false,
          link: null,
        },
        {
          id: 'g2',
          titulo: 'Recesso',
          inicio: iso(24 * 5),
          fim: iso(24 * 5 + 1),
          diaInteiro: false,
          link: null,
        },
      ].filter((g) => new Date(g.inicio) >= de && new Date(g.inicio) < ate),
      googleConectado: true,
    }
  }
  if (p === '/agenda') {
    const h = {
      dias: [1, 2, 3, 4, 5],
      faixas: [
        { inicio: '09:00', fim: '12:00' },
        { inicio: '14:00', fim: '17:00' },
      ],
      duracaoMin: 30,
      antecedenciaMin: 120,
      diasUteis: 5,
      quantos: 3,
    }
    return {
      configurado: true,
      padrao: h,
      data: [
        {
          id: 'ag1',
          usuarioId: 'u1',
          nome: 'Dr. Antonio',
          email: null,
          daDeyzi: true,
          horarios: h,
          minha: true,
        },
      ],
    }
  }
  if (p === '/processos')
    return {
      data: [
        {
          ...processo,
          ultimaMovimentacao: {
            nome: 'Julgado procedente o pedido',
            dataHora: '2026-12-18T12:00:00Z',
          },
        },
        {
          ...processo,
          id: 'pr2',
          numero: '06012341120268040001',
          tribunal: 'TJAM',
          orgao: '2ª Vara Cível de Manaus',
          ultimaMovimentacao: { nome: 'Conclusos para decisão', dataHora: iso(-30) },
        },
      ],
      datajudConfigurado: true,
    }
  if (p.startsWith('/processos/') && !p.startsWith('/processos/advogados'))
    return {
      ...processo,
      movimentacoes: [...movimentacoes].reverse(),
      publicacoes: publicacoesDoProcesso,
      datajudConfigurado: true,
    }
  if (p === '/publicacoes/contagem') return { novas: publicacoes.filter((x) => !x.lidaEm).length }
  if (p === '/publicacoes') {
    const lida = q.get('lida')
    return pag(
      publicacoes.filter((x) =>
        lida === 'false' ? !x.lidaEm : lida === 'true' ? !!x.lidaEm : true,
      ),
    )
  }
  if (p === '/processos/advogados')
    return {
      data: [
        {
          ...advogado,
          ativo: true,
          sincronizarAgora: false,
          ultimaSincronizacaoEm: iso(-2.3),
          ultimoErro: null,
          criadoEm: iso(-48),
        },
      ],
    }
  if (p === '/negocios') return pag(negocios)
  m = p.match(/^\/negocios\/([^/]+)(\/mover)?$/)
  if (m) return negocios.find((n) => n.id === m[1]) ?? negocios[0]
  m = p.match(/^\/contatos\/([^/]+)$/)
  if (m) {
    const tel = {
      id: 'tf1',
      ddd: '92',
      telefone: '981234567',
      formatado: '(92) 98123-4567',
      original: null,
      label: 'celular',
      principal: true,
    }
    return {
      id: m[1],
      nome: 'Maria Souza',
      email: 'maria.souza@exemplo.com',
      cargo: null,
      origem: 'whatsapp',
      origemDetalhe: 'Anúncio planejamento',
      observacoes: null,
      responsavelId: 'u1',
      criadoPor: 'u1',
      criadoEm: iso(-50),
      atualizadoEm: iso(-1),
      empresa: null,
      telefonePrincipal: tel,
      telefones: [tel],
      servicos: [servicos[0]],
      ultimaAtividade: iso(-1),
    }
  }
  if (p === '/notas')
    return pag([
      {
        id: 'nt1',
        conteudo: 'Conversou com a Deyzi pelo WhatsApp e marcou reunião.',
        contatoId: 'ct0',
        negocioId: null,
        criadoPor: 'u1',
        criadoEm: iso(-3),
        atualizadoEm: iso(-3),
        autor: { id: 'u1', nome: 'Antonio Colares' },
      },
    ])
  if (p === '/contatos') {
    const sem = (t) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
    const busca = sem(q0(q, 'q'))
    const todos = [
      ['ct1', 'Maria Souza', '(92) 98123-4567'],
      ['ct4', 'Maria Oliveira', '(92) 99111-2222'],
      ['ct2', 'Ana Ribeiro', '(92) 98765-4321'],
      ['ct3', 'Carla Mendes', '(92) 98222-3333'],
    ].map(([id, nome, f]) => ({ id, nome, telefonePrincipal: { formatado: f } }))
    return pag(busca ? todos.filter((c) => sem(c.nome).includes(busca)) : todos)
  }
  if (p === '/inicio/resumo')
    return {
      leads: {
        total: 48,
        anterior: 39,
        porDia: [5, 8, 6, 11, 9, 4, 5].map((t, i) => ({ dia: '2026-12-' + (12 + i), total: t })),
        etapas: { emTriagem: 9, reuniao: 12, equipe: 22, fora: 5 },
      },
      triagem: { total: 62, concluidas: 53, percentual: 86, minutosMedio: 4 },
      contratos: {
        porMes: [9, 11, 8, 14, 13, 17].map((t, i) => ({
          mes: '2026-' + String(7 + i).padStart(2, '0'),
          total: t,
        })),
        mesAtual: 17,
        mesAnterior: 13,
      },
    }
  console.log('SEM FIXTURE', metodo, p)
  return pag([])
}
http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    if (u.pathname.startsWith('/auth/v1/')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(
        JSON.stringify({
          id: 'u1',
          aud: 'authenticated',
          role: 'authenticated',
          email: U.email,
          app_metadata: {},
          user_metadata: {},
          created_at: iso(-900),
        }),
      )
    }
    if (u.pathname.startsWith('/api/publico/')) {
      const sub = u.pathname.slice('/api/publico/'.length)
      const m = sub.match(/^assinatura\/([^/]+)$/)
      let r = null
      if (m) r = estadoAssinatura(m[1])
      else if (sub === 'verificar' && req.method === 'GET')
        r = { nome: 'ColaresJur Advocacia', sigla: 'CJ', cor: '#7c3aed', logo: null }
      else if (sub === 'verificar')
        r = {
          encontrado: true,
          integro: true,
          codigo: 'CJ-7K4Q-92XM',
          documento: 'Contrato de honorários',
          escritorio: 'ColaresJur Advocacia',
          assinaturas: [
            { quem: 'Maria Souza', em: '2026-12-27T14:18:00Z' },
            { quem: 'ColaresJur Advocacia', em: '2026-12-27T15:40:00Z' },
          ],
          cadeiaIntegra: true,
        }
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify(r))
    }
    if (u.pathname.startsWith('/api/v1/')) {
      const r = api(u.pathname.slice(7), u.searchParams, req.method)
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify(r))
    }
    const p = http.request(NEXT + req.url, { method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    })
    p.on('error', (e) => {
      res.writeHead(502)
      res.end(String(e))
    })
    req.pipe(p)
  })
  .listen(3000, () => console.log('previa :3000'))
