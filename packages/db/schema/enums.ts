import { pgEnum } from 'drizzle-orm/pg-core'

export const papelUsuarioEnum = pgEnum('papel_usuario', ['dono', 'admin', 'membro'])

// 'interno' = conta mestre (ColaresJur): sem limites, fora da tela de planos (docs/alinhamento.md).
export const planoEnum = pgEnum('plano', ['free', 'pro', 'business', 'interno'])

export const origemContatoEnum = pgEnum('origem_contato', [
  'manual',
  'link',
  'whatsapp',
  'importacao',
  'instagram',
  'facebook',
])

export const tipoEtapaEnum = pgEnum('tipo_etapa', ['aberta', 'ganha', 'perdida'])

export const statusNegocioEnum = pgEnum('status_negocio', ['aberto', 'ganho', 'perdido'])

export const tipoAtividadeEnum = pgEnum('tipo_atividade', [
  'tarefa',
  'lembrete',
  'ligacao',
  'whatsapp',
  'email',
  'reuniao',
  'outro',
])

export const resultadoAtividadeEnum = pgEnum('resultado_atividade', [
  'respondeu',
  'agendou',
  'pediu_preco',
  'sem_interesse',
  'outro',
])

export const tipoCampoEnum = pgEnum('tipo_campo', [
  'texto',
  'numero',
  'data',
  'booleano',
  'selecao',
])

export const entidadeCampoEnum = pgEnum('entidade_campo', ['contato', 'empresa', 'negocio'])

export const statusImportacaoEnum = pgEnum('status_importacao', [
  'pendente',
  'processando',
  'concluida',
  'erro',
])

export const formatoExportacaoEnum = pgEnum('formato_exportacao', ['csv', 'json'])

export const entidadeExportacaoEnum = pgEnum('entidade_exportacao', [
  'contato',
  'empresa',
  'negocio',
  'atividade',
  'nota',
  'anexo',
  'tudo',
])

export const statusExportacaoEnum = pgEnum('status_exportacao', [
  'pendente',
  'processando',
  'concluida',
  'erro',
])

export const acaoAuditoriaEnum = pgEnum('acao_auditoria', ['criar', 'atualizar', 'remover'])

export const gatilhoAutomacaoEnum = pgEnum('gatilho_automacao', [
  'contato.criado',
  'negocio.criado',
  'negocio.etapa_alterada',
  'negocio.ganho',
  'negocio.perdido',
  'atividade.concluida',
])

export const statusExecucaoEnum = pgEnum('status_execucao', [
  'pendente',
  'executando',
  'sucesso',
  'erro',
])

export const labelTelefoneEnum = pgEnum('label_telefone', [
  'celular',
  'comercial',
  'residencial',
  'whatsapp',
  'outro',
])
