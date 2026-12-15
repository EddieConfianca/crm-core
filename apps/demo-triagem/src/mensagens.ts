/*
 * Textos da TELA da demo (faixa do topo, botões, painel) e as duas mensagens que só a
 * simulação manda (conversa encerrada e erro, que falam do menu da demo).
 * As mensagens do bot (as mesmas do WhatsApp) ficam em
 * packages/juridico/src/triagem/mensagens.ts, aguardando aprovação do dono.
 */
import type { Fluxo, TextosFim } from '@crmcore/juridico'

type Baloes = readonly string[]

export const STATUS_TEXTO = 'Texto provisório, aguarda aprovação'

export const AVISO_TOPO = 'Simulação para revisão interna — não digite dados reais'

export const ENCERRADA: Baloes = [
  'Esta conversa de simulação já terminou. Para testar de novo, use o menu e toque em "Recomeçar".',
]

export const ERRO: Baloes = [
  'Desculpe, algo deu errado com essa resposta. Use o menu e toque em "Voltar uma resposta" para tentar de novo.',
]

/* ---------------------------- Tela e painel ---------------------------- */

export const TELA = {
  placeholder: 'Mensagem',
  enviar: 'Enviar',
  digitando: 'digitando...',
  online: 'online',
  menu: 'Mais opções',
  voltar: 'Voltar uma resposta',
  recomecar: 'Recomeçar',
  verPainel: 'Ver o que o escritório recebe',
  fecharPainel: 'Fechar',
}

export const PAINEL = {
  titulo: 'O que o escritório recebe',
  fluxo: 'Fluxo',
  fluxos: {
    maternidade: 'Salário-maternidade',
    bpc: 'BPC/LOAS criança autista',
    planejamento: 'Planejamento previdenciário',
  } satisfies Record<Fluxo, string>,
  passo: 'Passo do roteiro',
  respostas: 'Respostas coletadas',
  anotacoes: 'Anotações para a equipe',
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

export const FIM_DA_SIMULACAO: TextosFim = { encerrada: ENCERRADA, erro: ERRO }
