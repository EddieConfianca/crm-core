// Seed da conta mestre ColaresJur. Idempotente e aditivo: pode rodar quantas vezes quiser.
// Roda com conexão direta (postgres, fora da RLS), numa transação: se algo falhar, nada muda.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type postgres from 'postgres'
import {
  camposComOpcoes,
  FUNIL_DO_SIGNUP,
  LABELS,
  NOME_ESCRITORIO,
  PIPELINES,
  RENOMEAR_ETAPAS_DO_SIGNUP,
  SERVICOS,
  type Pipeline,
} from './config'

type Sql = postgres.Sql
type Tx = postgres.TransactionSql

export interface OpcoesSeed {
  /** E-mail do dono, já cadastrado pelo signup normal do app. */
  donoEmail: string
  /** Canal de WhatsApp (instância da Evolution) da conta mestre. */
  canal?: { instancia: string; numero: string }
  /** Cria chave de API do n8n (escopo atendimento) se não houver uma ativa. */
  gerarChave?: boolean
}

export interface ResultadoSeed {
  contaId: string
  botId: string
  /** Valor da chave criada nesta rodada. Só existe aqui: o banco guarda prefixo + hash. */
  chaveNova: string | null
  /** O que mudou nesta rodada (vazio = já estava tudo em dia). */
  mudancas: string[]
}

export class ErroSeed extends Error {}

// Mesmo formato de apps/web/lib/api/chave-api.ts (crm_ + 32 bytes base64url; prefixo = 8
// primeiros caracteres; sha256 hex da chave completa).
function gerarChaveApi() {
  const chave = 'crm_' + randomBytes(32).toString('base64url')
  return {
    chave,
    prefixo: chave.slice(0, 8),
    hash: createHash('sha256').update(chave).digest('hex'),
  }
}

export async function seedColaresJur(sql: Sql, opcoes: OpcoesSeed): Promise<ResultadoSeed> {
  const resultado = await sql.begin((tx) => executar(tx, opcoes))
  return resultado as ResultadoSeed
}

async function executar(tx: Tx, opcoes: OpcoesSeed): Promise<ResultadoSeed> {
  const mudancas: string[] = []

  // ------------------------------------------------------------------ conta e dono
  const [dono] = await tx<{ id: string; conta_id: string; slug: string; plano: string }[]>`
    select u.id, u.conta_id, c.slug, c.plano
    from usuario u join conta c on c.id = u.conta_id
    where lower(u.email) = lower(${opcoes.donoEmail}) and u.papel = 'dono' and u.ativo
  `
  if (!dono) {
    throw new ErroSeed(
      'Dono não encontrado. Cadastre a conta pelo app (signup) com este e-mail e rode de novo.',
    )
  }
  const contaId = dono.conta_id

  if (dono.plano !== 'interno') {
    await tx`update conta set plano = 'interno' where id = ${contaId}`
    mudancas.push(`plano: ${dono.plano} -> interno`)
  }

  // ------------------------------------------------------------------ labels
  for (const [chave, valor] of Object.entries(LABELS)) {
    const criado = await tx`
      insert into configuracao_label (conta_id, chave, valor)
      values (${contaId}, ${chave}, ${valor})
      on conflict (conta_id, chave) do nothing
      returning id
    `
    if (criado.length) mudancas.push(`label ${chave} = ${valor}`)
  }

  // ------------------------------------------------------------------ serviços
  const servicos = await tx<{ nome: string; ordem: number }[]>`
    select nome, ordem from servico where conta_id = ${contaId}
  `
  let proximaOrdem = Math.max(-1, ...servicos.map((s) => s.ordem)) + 1
  for (const s of SERVICOS) {
    if (servicos.some((e) => e.nome === s.nome)) continue
    await tx`
      insert into servico (conta_id, nome, cor, ordem)
      values (${contaId}, ${s.nome}, ${s.cor}, ${proximaOrdem++})
    `
    mudancas.push(`serviço ${s.nome}`)
  }

  // ------------------------------------------------------------------ pipelines
  for (const [i, p] of PIPELINES.entries()) {
    await garantirPipeline(tx, contaId, p, i, mudancas)
  }

  // ------------------------------------------------------------------ campos personalizados
  for (const [ordem, c] of camposComOpcoes().entries()) {
    const [existente] = await tx<{ id: string; tipo: string; opcoes: string[] | null }[]>`
      select id, tipo, opcoes from campo_personalizado
      where conta_id = ${contaId} and entidade = 'negocio' and nome_interno = ${c.nomeInterno}
    `
    if (!existente) {
      await tx`
        insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo, opcoes, ordem)
        values (${contaId}, 'negocio', ${c.nomeInterno}, ${c.label}, ${c.tipo},
          ${c.opcoes ? tx.json(c.opcoes) : null}, ${ordem})
      `
      mudancas.push(`campo ${c.nomeInterno}`)
      continue
    }
    if (existente.tipo !== c.tipo) {
      throw new ErroSeed(
        `Campo ${c.nomeInterno} já existe com tipo ${existente.tipo} (configuração pede ${c.tipo}).`,
      )
    }
    // Seleção: acrescenta opções novas (novos roteiros) sem tirar as que a conta já tem.
    const atuais = existente.opcoes ?? []
    const novas = (c.opcoes ?? []).filter((o) => !atuais.includes(o))
    if (novas.length) {
      await tx`
        update campo_personalizado set opcoes = ${tx.json([...atuais, ...novas])}
        where id = ${existente.id}
      `
      mudancas.push(`campo ${c.nomeInterno}: opções ${novas.join(', ')}`)
    }
  }

  // ------------------------------------------------------------------ usuário de sistema Bot
  // Sem login (sem auth.users): só assina auditoria e criado_por das ações do bot.
  const emailBot = `bot@sistema.${dono.slug}.local`
  let [bot] = await tx<{ id: string; ativo: boolean }[]>`
    select id, ativo from usuario where conta_id = ${contaId} and email = ${emailBot}
  `
  if (!bot) {
    bot = { id: randomUUID(), ativo: true }
    await tx`
      insert into usuario (id, conta_id, nome, email, papel)
      values (${bot.id}, ${contaId}, 'Bot', ${emailBot}, 'membro')
    `
    mudancas.push('usuário de sistema Bot')
  } else if (!bot.ativo) {
    await tx`update usuario set ativo = true where id = ${bot.id}`
    mudancas.push('usuário de sistema Bot reativado')
  }

  // ------------------------------------------------------------------ módulos
  for (const modulo of ['atendimento', 'assinatura']) {
    const r = await tx`
      insert into conta_modulo (conta_id, modulo) values (${contaId}, ${modulo})
      on conflict (conta_id, modulo) do update set ativo = true
        where conta_modulo.ativo = false
      returning id
    `
    if (r.length) mudancas.push(`módulo ${modulo}`)
  }

  // ------------------------------------------------------------------ canal de WhatsApp
  if (opcoes.canal) {
    const { instancia, numero } = opcoes.canal
    const [canal] = await tx<{ conta_id: string; nome_escritorio: string | null }[]>`
      select conta_id, nome_escritorio from canal_whatsapp where instancia = ${instancia}
    `
    if (canal && canal.conta_id !== contaId) {
      throw new ErroSeed(`Instância ${instancia} já pertence a outra conta.`)
    }
    if (!canal) {
      // Conta mestre: Evolution não oficial, só para testes internos (docs/alinhamento.md).
      // bot_ativo começa desligado: alguém liga quando o fluxo estiver conferido.
      await tx`
        insert into canal_whatsapp (conta_id, instancia, numero, conector, bot_ativo, nome_escritorio)
        values (${contaId}, ${instancia}, ${numero.replace(/\D/g, '')}, 'evolution_baileys', false,
          ${NOME_ESCRITORIO})
      `
      mudancas.push(`canal de WhatsApp ${instancia}`)
    } else if (!canal.nome_escritorio?.trim()) {
      // Canal de antes de 09/12: ganha o nome do escritório; nome já preenchido não muda.
      await tx`
        update canal_whatsapp set nome_escritorio = ${NOME_ESCRITORIO} where instancia = ${instancia}
      `
      mudancas.push(`canal de WhatsApp ${instancia}: nome do escritório`)
    }
  }

  // ------------------------------------------------------------------ chave de API do n8n
  let chaveNova: string | null = null
  const chaves = await tx<{ id: string; usuario_sistema_id: string | null }[]>`
    select id, usuario_sistema_id from chave_api
    where conta_id = ${contaId} and revogada_em is null and 'atendimento' = any(escopos)
  `
  for (const c of chaves.filter((c) => c.usuario_sistema_id !== bot.id)) {
    await tx`update chave_api set usuario_sistema_id = ${bot.id} where id = ${c.id}`
    mudancas.push('chave de API ligada ao Bot')
  }
  if (opcoes.gerarChave && !chaves.length) {
    const { chave, prefixo, hash } = gerarChaveApi()
    await tx`
      insert into chave_api (conta_id, nome, prefixo, hash, escopos, usuario_sistema_id, criado_por)
      values (${contaId}, 'n8n', ${prefixo}, ${hash}, ${['atendimento']}, ${bot.id}, ${dono.id})
    `
    chaveNova = chave
    mudancas.push(`chave de API ${prefixo}…`)
  }

  return { contaId, botId: bot.id, chaveNova, mudancas }
}

async function garantirPipeline(
  tx: Tx,
  contaId: string,
  alvo: Pipeline,
  ordem: number,
  mudancas: string[],
): Promise<void> {
  let [p] = await tx<{ id: string }[]>`
    select id from pipeline where conta_id = ${contaId} and nome = ${alvo.nome}
  `
  let renomearEtapas = false

  if (!p && alvo.padrao) {
    // Primeira rodada: o funil genérico do signup vira o pipeline padrão da configuração.
    ;[p] = await tx<{ id: string }[]>`
      select id from pipeline
      where conta_id = ${contaId} and nome = ${FUNIL_DO_SIGNUP} and padrao
    `
    if (p) {
      await tx`update pipeline set nome = ${alvo.nome} where id = ${p.id}`
      mudancas.push(`pipeline ${FUNIL_DO_SIGNUP} -> ${alvo.nome}`)
      renomearEtapas = true
    }
  }
  if (!p) {
    ;[p] = await tx<{ id: string }[]>`
      insert into pipeline (conta_id, nome, padrao, ordem)
      values (${contaId}, ${alvo.nome}, false, ${ordem})
      returning id
    `
    mudancas.push(`pipeline ${alvo.nome}`)
  }
  const pipelineId = p!.id

  if (alvo.padrao) {
    const outros = await tx`
      update pipeline set padrao = false
      where conta_id = ${contaId} and padrao and id <> ${pipelineId}
      returning id
    `
    const este = await tx`
      update pipeline set padrao = true where id = ${pipelineId} and not padrao returning id
    `
    if (outros.length || este.length) mudancas.push(`pipeline padrão: ${alvo.nome}`)
  }

  if (renomearEtapas) {
    for (const [de, para] of Object.entries(RENOMEAR_ETAPAS_DO_SIGNUP)) {
      await tx`
        update etapa set nome = ${para}
        where pipeline_id = ${pipelineId} and nome = ${de}
          and not exists (select 1 from etapa where pipeline_id = ${pipelineId} and nome = ${para})
      `
    }
  }

  // Etapas: cria as que faltam, acerta o tipo e a ordem. Etapas extras (criadas pela conta)
  // ficam depois das da configuração, na ordem em que estavam. Nunca apaga etapa.
  let etapas = await tx<{ id: string; nome: string; tipo: string; ordem: number }[]>`
    select id, nome, tipo, ordem from etapa where pipeline_id = ${pipelineId} order by ordem
  `
  for (const e of alvo.etapas) {
    const existente = etapas.find((x) => x.nome === e.nome)
    if (!existente) {
      await tx`
        insert into etapa (pipeline_id, nome, ordem, tipo)
        values (${pipelineId}, ${e.nome}, ${1000 + etapas.length}, ${e.tipo})
      `
      mudancas.push(`etapa ${alvo.nome} / ${e.nome}`)
    } else if (existente.tipo !== e.tipo) {
      await tx`update etapa set tipo = ${e.tipo} where id = ${existente.id}`
      mudancas.push(`etapa ${alvo.nome} / ${e.nome}: tipo ${e.tipo}`)
    }
    etapas = await tx<{ id: string; nome: string; tipo: string; ordem: number }[]>`
      select id, nome, tipo, ordem from etapa where pipeline_id = ${pipelineId} order by ordem
    `
  }

  const nomes = alvo.etapas.map((e) => e.nome)
  const ordenadas = [
    ...nomes.map((n) => etapas.find((e) => e.nome === n)!),
    ...etapas.filter((e) => !nomes.includes(e.nome)),
  ]
  for (const [i, e] of ordenadas.entries()) {
    if (e.ordem !== i) await tx`update etapa set ordem = ${i} where id = ${e.id}`
  }
}
