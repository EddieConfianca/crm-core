// Modelos dos documentos para assinatura (E22). Puro, sem I/O.
// O escritório edita o texto em Configurações › Assinatura (tabela modelo_documento). Sem
// modelo salvo, vale o padrão abaixo, marcado para revisão: o texto jurídico final é do
// Dr. Antonio.

export type TipoDocumento = 'contrato' | 'procuracao' | 'declaracao'

export interface ModeloDocumento {
  tipo: TipoDocumento
  nome: string
  conteudo: string
  /** Contrato de honorários: as duas partes assinam. */
  exigeEscritorio: boolean
}

/** Campos que o texto pode usar, com o rótulo mostrado quando falta preencher. */
export const CAMPOS = {
  nome: 'Nome',
  cpf: 'CPF',
  endereco: 'Endereço',
  beneficio: 'Benefício',
  honorarios: 'Honorários',
  escritorio: 'Escritório',
  cidade: 'Cidade',
  data: 'Data',
} as const

export type Campo = keyof typeof CAMPOS
export type ValoresCampos = Partial<Record<Campo, string>>

/** Campos que a pessoa digita no envio quando a ficha não tem. */
export const CAMPOS_DIGITAVEIS: readonly Campo[] = ['cpf', 'endereco', 'honorarios', 'cidade']

export const AVISO_EXEMPLO = 'MODELO DE EXEMPLO — revise o texto em Configurações › Assinatura.'

export const TIPOS: readonly TipoDocumento[] = ['contrato', 'procuracao', 'declaracao']

export const MODELOS_PADRAO: Record<TipoDocumento, ModeloDocumento> = {
  contrato: {
    tipo: 'contrato',
    nome: 'Contrato de honorários',
    exigeEscritorio: true,
    conteudo: `${AVISO_EXEMPLO}

CONTRATANTE: {nome}, CPF {cpf}, residente em {endereco}.

CONTRATADO: {escritorio}.

1. Objeto. O CONTRATADO prestará serviços de advocacia para requerer o benefício de {beneficio}, na via administrativa e, se necessário, na judicial.

2. Honorários. Pelos serviços, o CONTRATANTE pagará: {honorarios}.

3. Obrigações do CONTRATANTE. Entregar os documentos pedidos e manter o telefone e o endereço atualizados.

4. Assinatura eletrônica. As partes aceitam assinar este contrato eletronicamente, nos termos da Lei 14.063/2020 e do art. 10, § 2º, da MP 2.200-2/2001.

{cidade}, {data}.`,
  },
  procuracao: {
    tipo: 'procuracao',
    nome: 'Procuração',
    exigeEscritorio: false,
    conteudo: `${AVISO_EXEMPLO}

OUTORGANTE: {nome}, CPF {cpf}, residente em {endereco}.

OUTORGADO: {escritorio}.

PODERES: os da cláusula ad judicia et extra, para representar o OUTORGANTE perante o INSS e o Poder Judiciário no pedido do benefício de {beneficio}, podendo requerer, recorrer, desistir, transigir, receber e dar quitação.

{cidade}, {data}.`,
  },
  declaracao: {
    tipo: 'declaracao',
    nome: 'Declaração de hipossuficiência',
    exigeEscritorio: false,
    conteudo: `${AVISO_EXEMPLO}

Eu, {nome}, CPF {cpf}, residente em {endereco}, declaro, para os fins do art. 99 do Código de Processo Civil, que não tenho condições de pagar as custas do processo e os honorários de advogado sem prejuízo do meu sustento e do da minha família.

{cidade}, {data}.`,
  },
}

const PADRAO_CAMPO = /\{(\w+)\}/g

/** Campos usados no texto, na ordem em que aparecem (sem repetir). */
export function camposDoTexto(conteudo: string): Campo[] {
  const vistos = new Set<Campo>()
  for (const m of conteudo.matchAll(PADRAO_CAMPO)) {
    const c = m[1] as Campo
    if (c in CAMPOS) vistos.add(c)
  }
  return [...vistos]
}

/**
 * Preenche o texto. Campo vazio vira uma linha em branco e entra em `faltando` (a tela pede antes
 * de enviar). Campo que não existe fica como está.
 */
export function preencher(
  conteudo: string,
  valores: ValoresCampos,
): { texto: string; faltando: Campo[] } {
  const faltando = new Set<Campo>()
  const texto = conteudo.replace(PADRAO_CAMPO, (inteiro, nome: string) => {
    if (!(nome in CAMPOS)) return inteiro
    const v = valores[nome as Campo]?.trim()
    if (v) return v
    faltando.add(nome as Campo)
    return '____________________'
  })
  return { texto, faltando: [...faltando] }
}

/** "27 de dezembro de 2026", no fuso da conta. */
export function dataPorExtenso(d: Date, fuso = 'America/Manaus'): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: fuso,
  }).format(d)
}

/** CPF com máscara: 123.456.789-01. Outro formato volta como veio. */
export function formatarCpf(cpf: string): string {
  const d = cpf.replace(/\D/g, '')
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}

/** CPF parcial para o certificado e a tela: •••.456.789-•• */
export function mascararCpf(cpf: string | null | undefined): string | null {
  const d = (cpf ?? '').replace(/\D/g, '')
  return d.length === 11 ? `•••.${d.slice(3, 6)}.${d.slice(6, 9)}-••` : null
}

/** Telefone parcial: (92) •••••-4471 */
export function mascararTelefone(numero: string | null | undefined): string | null {
  const d = (numero ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length < 10) return null
  return `(${d.slice(0, 2)}) •••••-${d.slice(-4)}`
}

/** E-mail parcial: ma•••@gmail.com */
export function mascararEmail(email: string | null | undefined): string | null {
  const [u, dom] = (email ?? '').split('@')
  if (!u || !dom) return null
  return `${u.slice(0, 2)}•••@${dom}`
}
