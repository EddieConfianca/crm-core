// Bot de triagem no WhatsApp, Instagram e Facebook (E8): recebe a mensagem da Evolution (ou da
// Meta, em meta.ts), grava no Atendimento e,
// depois de alguns segundos sem mensagem nova, responde pelo motor de diálogo de
// @crmcore/juridico. Desfecho sempre pelo motor de regras (CLAUDE.md, regra 5).
//
// Roda com service_role: a conta vem do canal da instância configurada no servidor
// (EVOLUTION_INSTANCIA), nunca do corpo da mensagem, e toda gravação passa pelas funções
// bot_atendimento_* / integracao_atendimento_*, que filtram conta_id e assinam como "Bot".
// Logs só com ids e os 4 últimos dígitos do número: nunca o texto (CPF, saúde).

import { randomUUID } from 'node:crypto'
import {
  AGENDA,
  BENEFICIO_DO_FLUXO,
  baloesDeMidia,
  confirmarReuniao,
  descreverHorario,
  oferecerAgenda,
  reoferecerAgenda,
  type Intervalo,
  camposDaTriagem,
  comecarBot,
  conclusaoDaTriagem,
  ETAPA_DO_RESULTADO,
  MOTIVOS,
  nomeUtilizavel,
  origemDoLead,
  passarParaEquipe,
  responderBot,
  ROTEIRO_DO_FLUXO,
  SALARIO_MINIMO_VIGENTE,
  sensiveisDaTriagem,
  separarCpf,
  VERSAO_AVISO_LGPD,
  WHATSAPP,
  type ConfigTriagem,
  type EstadoBot,
  type MidiaSemTexto,
  type PassoBot,
} from '@crmcore/juridico'
import { VERSAO_REGRAS } from '@crmcore/regras'
import { checar } from '../api/resposta'
import type { Supabase } from '../api/supabase'
import { formatarTelefone, normalizarTelefone } from '../api/telefone'
import type { AgendaDaDeyzi } from '../agenda/deyzi'
import type { ConfigBot } from './config'
import { lerWebhook, numeroMascarado, tempoDigitando, type Evolution } from './evolution'
import type { Ia } from './groq'
import { JANELA_MS, lerWebhookMeta, type CanalRede, type Meta } from './meta'
import { proximoEm, type Lembrete } from '../atendimento/follow-up'
import { preencherTexto } from '../atendimento/textos'

export interface Dependencias {
  db: Supabase
  evolution: Evolution
  /** Instagram e Facebook; `null` quando não configurados no .env. */
  meta?: Meta | null
  ia: Ia | null
  /** Google Agenda da Deyzi; `null` quando o Google não está configurado no .env. */
  agenda?: AgendaDaDeyzi | null
  config: ConfigBot
  agora?: () => Date
  log?: Pick<Console, 'info' | 'warn' | 'error'>
}

interface ContextoConta {
  contaId: string
  usuarioId: string
  nomeConta: string
  /** Nome com que o bot se apresenta (canal_whatsapp.nome_escritorio; vazio = da conta). */
  nomeEscritorio: string
  fusoHorario: string
}

/** Para onde o bot responde: número no WhatsApp ou pessoa no Instagram/Facebook. */
export type Destino = { canal: 'whatsapp'; id: string } | { canal: CanalRede; id: string }

/** O que fica em estado_bot.estado. */
interface EstadoGuardado {
  bot: EstadoBot
  triagemId: string | null
  /** Consentimento LGPD já registrado nesta conversa. */
  consentimento: boolean
}

interface LinhaMensagem {
  id: string
  tipo: string
  conteudo: string | null
  criado_em: string
}

/** Limite por número: até 20 mensagens por minuto e 300 por dia. */
const LIMITES = [
  { max: 20, janelaMs: 60_000 },
  { max: 300, janelaMs: 86_400_000 },
]

export class Bot {
  private contexto: { valor: ContextoConta; ate: number } | null = null
  private nomes = new Map<string, string | null>()
  private recebidas = new Map<string, number[]>()
  /** Ids já vistos: o webhook global e o da instância mandam a mesma mensagem duas vezes. */
  private vistas = new Set<string>()
  private readonly agora: () => Date
  private readonly log: Pick<Console, 'info' | 'warn' | 'error'>

  constructor(private readonly d: Dependencias) {
    this.agora = d.agora ?? (() => new Date())
    this.log = d.log ?? console
  }

  private async ctx(): Promise<ContextoConta> {
    if (this.contexto && this.contexto.ate > Date.now()) return this.contexto.valor
    const valor = checar(
      await this.d.db.rpc('bot_atendimento_contexto', { p_instancia: this.d.config.instancia }),
    ) as ContextoConta
    this.contexto = { valor, ate: Date.now() + 60_000 }
    return valor
  }

  private passouDoLimite(numero: string): boolean {
    const agora = Date.now()
    const maior = LIMITES[LIMITES.length - 1]!.janelaMs
    const lista = (this.recebidas.get(numero) ?? []).filter((t) => agora - t < maior)
    const estourou = LIMITES.some(
      (l) => lista.filter((t) => agora - t < l.janelaMs).length >= l.max,
    )
    if (!estourou) lista.push(agora)
    this.recebidas.set(numero, lista)
    if (this.recebidas.size > 5000) {
      for (const [k, v] of this.recebidas)
        if (v.every((t) => agora - t > maior)) this.recebidas.delete(k)
    }
    return estourou
  }

  /**
   * Webhook MESSAGES_UPSERT: grava a mensagem do cliente. Devolve a conversa quando o bot
   * deve responder (contato novo com o bot ligado); `null` quando ignora ou só registra.
   */
  async receber(corpo: unknown): Promise<{ conversaId: string } | null> {
    const lido = lerWebhook(corpo)
    if ('ignorar' in lido) return null
    const msg = lido.mensagem
    if (msg.instancia !== this.d.config.instancia) {
      this.log.warn(`[bot] mensagem de outra instância ignorada (${msg.instancia})`)
      return null
    }
    const tel = normalizarTelefone(msg.numero)
    if (!tel.valido || !tel.ddd) {
      this.log.warn(
        `[bot] número fora do padrão brasileiro ignorado (${numeroMascarado(msg.numero)})`,
      )
      return null
    }
    if (this.vistas.has(msg.id)) return null
    this.vistas.add(msg.id)
    if (this.vistas.size > 2000) this.vistas.delete(this.vistas.values().next().value!)
    if (this.passouDoLimite(msg.numero)) {
      this.log.warn(`[bot] limite de mensagens do número ${numeroMascarado(msg.numero)}`)
      return null
    }

    const ctx = await this.ctx()
    let texto = msg.texto
    if (msg.tipo === 'audio' && this.d.ia) texto = await this.transcrever(msg.id)
    const { texto: semCpf, cpfs } = texto ? separarCpf(texto) : { texto: null, cpfs: [] }

    const r = checar(
      await this.d.db.rpc('bot_atendimento_receber', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioId,
        p_instancia: msg.instancia,
        p_numero: msg.numero,
        p_ddd: tel.ddd,
        p_telefone: tel.telefone,
        p_nome: nomeUtilizavel(msg.nome) ?? formatarTelefone(tel.ddd, tel.telefone),
        p_bot_ativo: this.d.config.botAtivo,
        p_id_externo: msg.id,
        p_tipo: msg.tipo,
        p_conteudo: semCpf,
        p_origem_detalhe: origemDoLead(msg.anuncio),
      }),
    ) as { conversaId: string; status: string; mensagemNova: boolean }
    if (!r.mensagemNova) return null

    for (const cpf of cpfs) await this.guardarSensivel(ctx, r.conversaId, 'cpf', cpf)
    this.nomes.set(r.conversaId, msg.nome)
    if (r.status !== 'bot' || !this.d.config.botAtivo) return null
    return { conversaId: r.conversaId }
  }

  private async transcrever(mensagemId: string): Promise<string | null> {
    try {
      const midia = await this.d.evolution.baixarMidia(mensagemId)
      return midia ? await this.d.ia!.transcrever(midia.base64, midia.mimetype) : null
    } catch (e) {
      this.log.warn(`[bot] áudio ${mensagemId} sem transcrição: ${(e as Error).message}`)
      return null
    }
  }

  private async guardarSensivel(
    ctx: ContextoConta,
    conversaId: string,
    tipo: string,
    valor: string,
  ) {
    if (!this.d.config.chaveCifra) {
      this.log.warn(`[bot] ${tipo} descartado: falta DADOS_SENSIVEIS_CHAVE no .env`)
      return
    }
    checar(
      await this.d.db.rpc('bot_atendimento_guardar_sensivel', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioId,
        p_conversa_id: conversaId,
        p_tipo: tipo,
        p_valor: valor,
        p_chave_cifra: this.d.config.chaveCifra,
      }),
    )
  }

  private hoje(fuso: string): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(this.agora())
  }

  private async statusDa(ctx: ContextoConta, conversaId: string) {
    return checar(
      await this.d.db
        .from('conversa')
        .select('status, canal, numero_whatsapp, id_rede')
        .eq('id', conversaId)
        .eq('conta_id', ctx.contaId)
        .maybeSingle(),
    ) as {
      status: string
      canal: Destino['canal']
      numero_whatsapp: string | null
      id_rede: string | null
    } | null
  }

  /**
   * Responde a conversa: junta as mensagens do cliente que o bot ainda não leu, passa pelo
   * motor, manda as respostas e grava no CRM. Chamar uma vez por conversa por vez (fila.ts).
   */
  /**
   * Webhook da Meta (Instagram e Messenger): grava cada mensagem e devolve as conversas em que
   * o bot deve responder. Mesmas regras do WhatsApp: deduplicação, limite por pessoa, CPF só
   * cifrado, áudio transcrito.
   */
  async receberMeta(corpo: unknown): Promise<string[]> {
    const meta = this.d.meta
    if (!meta) return []
    const responder: string[] = []
    for (const msg of lerWebhookMeta(corpo, this.d.config.meta)) {
      if (this.vistas.has(msg.id)) continue
      this.vistas.add(msg.id)
      if (this.vistas.size > 2000) this.vistas.delete(this.vistas.values().next().value!)
      const chave = `${msg.canal}:${msg.idRede}`
      if (this.passouDoLimite(chave)) {
        this.log.warn(`[bot] limite de mensagens de ${msg.canal} …${msg.idRede.slice(-4)}`)
        continue
      }

      const ctx = await this.ctx()
      let texto = msg.texto
      if (msg.tipo === 'audio' && msg.urlMidia && this.d.ia) {
        texto = await this.transcreverUrl(meta, msg.urlMidia, msg.id)
      }
      const { texto: semCpf, cpfs } = texto ? separarCpf(texto) : { texto: null, cpfs: [] }
      const nome = nomeUtilizavel(await meta.nome(msg.canal, msg.idRede).catch(() => null))

      const r = checar(
        await this.d.db.rpc('bot_atendimento_receber_rede', {
          p_conta_id: ctx.contaId,
          p_usuario_id: ctx.usuarioId,
          p_canal: msg.canal,
          p_conta_rede: msg.contaRede,
          p_id_rede: msg.idRede,
          p_nome: nome,
          p_bot_ativo: this.d.config.botAtivo,
          p_id_externo: msg.id,
          p_tipo: msg.tipo,
          p_conteudo: semCpf,
          p_origem_detalhe: origemDoLead(msg.anuncio, msg.canal),
        }),
      ) as { conversaId: string; status: string; mensagemNova: boolean }
      if (!r.mensagemNova) continue

      for (const cpf of cpfs) await this.guardarSensivel(ctx, r.conversaId, 'cpf', cpf)
      this.nomes.set(r.conversaId, nome)
      if (r.status === 'bot' && this.d.config.botAtivo && !responder.includes(r.conversaId)) {
        responder.push(r.conversaId)
      }
    }
    return responder
  }

  private async transcreverUrl(meta: Meta, url: string, id: string): Promise<string | null> {
    try {
      const midia = await meta.baixarMidia(url)
      return midia ? await this.d.ia!.transcrever(midia.base64, midia.mimetype) : null
    } catch (e) {
      this.log.warn(`[bot] áudio ${id} sem transcrição: ${(e as Error).message}`)
      return null
    }
  }

  async processar(conversaId: string): Promise<void> {
    if (!this.d.config.botAtivo) return
    const ctx = await this.ctx()
    const conversa = await this.statusDa(ctx, conversaId)
    if (conversa?.status !== 'bot') return

    const linha = checar(
      await this.d.db
        .from('estado_bot')
        .select('estado, processado_ate')
        .eq('conversa_id', conversaId)
        .eq('conta_id', ctx.contaId)
        .maybeSingle(),
    ) as { estado: EstadoGuardado; processado_ate: string | null } | null
    let q = this.d.db
      .from('mensagem')
      .select('id, tipo, conteudo, criado_em')
      .eq('conversa_id', conversaId)
      .eq('conta_id', ctx.contaId)
      .eq('autor', 'cliente')
    if (linha?.processado_ate) q = q.gt('criado_em', linha.processado_ate)
    const msgs = checar(await q.order('criado_em').limit(50)) as LinhaMensagem[]
    if (!msgs.length) return
    const ate = msgs[msgs.length - 1]!.criado_em
    const guardado = linha?.estado ?? null

    const destino = destinoDa(conversa)
    // Conversa devolvida pela equipe (follow-up): só conta o que a pessoa disse depois.
    const fu = await this.followUpAtivo(ctx, conversaId)
    if (fu) {
      const novas = msgs.filter((m) => Date.parse(m.criado_em) > Date.parse(fu.criado_em))
      if (!novas.length) {
        if (guardado) await this.salvar(ctx, conversaId, guardado, ate)
        return
      }
      try {
        await this.fimFollowUp(ctx, fu.id, 'respondido')
        await this.retomar(ctx, conversaId, destino, guardado, novas, ate)
      } catch (e) {
        this.log.error(`[bot] erro ao retomar a conversa ${conversaId}: ${(e as Error).message}`)
        await this.falhar(ctx, conversaId, destino, guardado, ate)
      }
      return
    }
    try {
      await this.responder(ctx, conversaId, destino, guardado, msgs, ate)
    } catch (e) {
      this.log.error(`[bot] erro na conversa ${conversaId}: ${(e as Error).message}`)
      await this.falhar(ctx, conversaId, destino, guardado, ate)
    }
  }

  /* ------------------------------ Follow-up ------------------------------ */

  private async followUpAtivo(ctx: ContextoConta, conversaId: string) {
    return checar(
      await this.d.db
        .from('follow_up')
        .select('id, criado_em')
        .eq('conta_id', ctx.contaId)
        .eq('conversa_id', conversaId)
        .eq('status', 'ativo')
        .maybeSingle(),
    ) as { id: string; criado_em: string } | null
  }

  private async fimFollowUp(
    ctx: ContextoConta,
    id: string,
    motivo: 'esgotado' | 'sem_janela' | 'respondido' | 'cancelado',
  ) {
    checar(
      await this.d.db.rpc('bot_follow_up_fim', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioId,
        p_follow_up_id: id,
        p_motivo: motivo,
      }),
    )
  }

  /**
   * Lembretes vencidos (chamado a cada minuto pelo agendador): manda o próximo lembrete ou, se
   * acabaram, encerra. Assumida por alguém no meio do caminho: cancela. Instagram/Facebook fora
   * das 24 h da Meta: volta para a equipe com tarefa. Devolve quantos tratou.
   */
  async followUps(): Promise<number> {
    if (!this.d.config.botAtivo) return 0
    const ctx = await this.ctx()
    const agora = this.agora()
    const vencidos = checar(
      await this.d.db
        .from('follow_up')
        .select('id, conversa_id, lembretes, enviados')
        .eq('conta_id', ctx.contaId)
        .eq('status', 'ativo')
        .lte('proximo_em', agora.toISOString())
        .order('proximo_em')
        .limit(20),
    ) as { id: string; conversa_id: string; lembretes: Lembrete[]; enviados: number }[]
    for (const f of vencidos) {
      try {
        await this.lembrar(ctx, f, agora)
      } catch (e) {
        this.log.warn(`[bot] lembrete da conversa ${f.conversa_id}: ${(e as Error).message}`)
      }
    }
    return vencidos.length
  }

  private async lembrar(
    ctx: ContextoConta,
    f: { id: string; conversa_id: string; lembretes: Lembrete[]; enviados: number },
    agora: Date,
  ) {
    const conv = await this.statusDa(ctx, f.conversa_id)
    if (!conv || conv.status !== 'bot') return this.fimFollowUp(ctx, f.id, 'cancelado')
    if (f.enviados >= f.lembretes.length) return this.fimFollowUp(ctx, f.id, 'esgotado')
    if (conv.canal !== 'whatsapp') {
      const ultima = checar(
        await this.d.db
          .from('mensagem')
          .select('criado_em')
          .eq('conversa_id', f.conversa_id)
          .eq('autor', 'cliente')
          .order('criado_em', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as { criado_em: string } | null
      if (!ultima || agora.getTime() - Date.parse(ultima.criado_em) > JANELA_MS) {
        return this.fimFollowUp(ctx, f.id, 'sem_janela')
      }
    }
    const contato = checar(
      await this.d.db
        .from('conversa_resumo')
        .select('contato_nome')
        .eq('id', f.conversa_id)
        .maybeSingle(),
    ) as { contato_nome: string } | null
    const texto = preencherTexto(f.lembretes[f.enviados]!.texto, {
      nome: contato?.contato_nome ?? '',
      meuNome: 'Deyzi',
      escritorio: ctx.nomeEscritorio || ctx.nomeConta,
    })
    await this.enviar(ctx, f.conversa_id, destinoDa(conv), [texto])
    checar(
      await this.d.db.rpc('bot_follow_up_enviado', {
        p_conta_id: ctx.contaId,
        p_usuario_id: ctx.usuarioId,
        p_follow_up_id: f.id,
        p_proximo_em: proximoEm(f.lembretes, f.enviados + 1, agora).toISOString(),
      }),
    )
  }

  /**
   * A pessoa respondeu a um lembrete: a Deyzi retoma. Triagem pela metade (ou escolhendo horário):
   * segue de onde parou. Qualificada sem reunião e com agenda: oferece horários de novo. Senão,
   * passa para a fila da equipe.
   */
  private async retomar(
    ctx: ContextoConta,
    conversaId: string,
    destino: Destino,
    guardado: EstadoGuardado | null,
    msgs: LinhaMensagem[],
    ate: string,
  ) {
    const bot = guardado?.bot
    const pelaMetade =
      !bot ||
      bot.etapa === 'nome' ||
      bot.etapa === 'agenda' ||
      (bot.etapa === 'triagem' && !!bot.dialogo && !bot.dialogo.encerrada)
    if (pelaMetade || !bot) return this.responder(ctx, conversaId, destino, guardado, msgs, ate)

    const primeiro = bot.nome?.trim().split(/\s+/)[0]
    const ola = `Que bom ter você de volta${primeiro ? `, ${primeiro}` : ''}!`
    const base: PassoBot = {
      estado: { ...bot, etapa: 'triagem' },
      baloes: [ola],
      entendeu: true,
      pergunta: null,
      leitura: null,
      eventos: {},
    }
    let passo: PassoBot | null = null
    const fluxo = bot.dialogo?.fluxo
    if (this.d.agenda && fluxo) {
      const r = checar(
        await this.d.db
          .from('conversa_resumo')
          .select('triagem_desfecho, reuniao_em')
          .eq('id', conversaId)
          .maybeSingle(),
      ) as { triagem_desfecho: string | null; reuniao_em: string | null } | null
      if (r?.triagem_desfecho === 'reuniao' && !r.reuniao_em) {
        try {
          const oferta = await this.d.agenda.livres(ctx.contaId, ctx.fusoHorario)
          if (oferta) {
            passo = oferecerAgenda(base, fluxo, {
              horarios: oferta.horarios,
              fuso: ctx.fusoHorario,
              nomeAdvogado: oferta.nomeAdvogado,
            })
          }
        } catch (e) {
          this.log.warn(`[agenda] sem horários ao retomar ${conversaId}: ${(e as Error).message}`)
        }
      }
    }
    passo ??= {
      ...base,
      estado: { ...bot, etapa: 'equipe' },
      baloes: [ola, 'Vou avisar a equipe para continuar seu atendimento por aqui.'],
      eventos: { passouParaEquipe: true },
    }
    await this.enviar(ctx, conversaId, destino, passo.baloes)
    const novo = await this.gravarNoCrm(ctx, conversaId, guardado, passo)
    await this.salvar(ctx, conversaId, novo, ate)
  }

  private async responder(
    ctx: ContextoConta,
    conversaId: string,
    destino: Destino,
    guardado: EstadoGuardado | null,
    msgs: LinhaMensagem[],
    ate: string,
  ) {
    const texto = msgs
      .map((m) => m.conteudo?.trim())
      .filter(Boolean)
      .join('\n')
    const midias: MidiaSemTexto[] = msgs
      .filter((m) => !m.conteudo?.trim())
      .map((m) =>
        m.tipo === 'audio'
          ? this.d.ia
            ? 'audio_nao_entendido'
            : 'audio_sem_transcricao'
          : 'arquivo',
      )
    const hoje = this.hoje(ctx.fusoHorario)
    const config: ConfigTriagem = {
      nomeEscritorio: ctx.nomeEscritorio,
      salarioMinimo: SALARIO_MINIMO_VIGENTE,
      hoje,
    }

    let passo: PassoBot
    if (!guardado) {
      passo = comecarBot(texto || null, this.nomes.get(conversaId) ?? null, config)
      if (!texto && midias.length)
        passo = { ...passo, baloes: [...passo.baloes, ...baloesDeMidia(midias)] }
    } else if (!texto) {
      const calado = guardado.bot.etapa === 'equipe'
      passo = {
        estado: guardado.bot,
        baloes: calado ? [] : baloesDeMidia(midias),
        entendeu: true,
        pergunta: null,
        leitura: null,
        eventos: {},
      }
    } else {
      passo = responderBot(guardado.bot, texto, config)
      if (!passo.entendeu && passo.pergunta && this.d.ia) {
        passo = await this.tentarIa(guardado.bot, passo, texto, config)
      }
    }

    const agendado = await this.agendar(ctx, conversaId, guardado, passo)
    passo = agendado.passo

    await this.enviar(ctx, conversaId, destino, passo.baloes)
    const novo = await this.gravarNoCrm(ctx, conversaId, guardado, passo)
    await this.gravarAgenda(ctx, novo.triagemId, passo, agendado.reuniao)
    await this.salvar(ctx, conversaId, novo, ate)
  }

  /**
   * Agenda do advogado (E12): no desfecho "marcar reunião" oferece os horários livres; quando a
   * pessoa escolhe, cria o evento com Google Meet. Qualquer falha do Google: a equipe combina o
   * horário (tarefa), como antes da agenda.
   */
  private async agendar(
    ctx: ContextoConta,
    conversaId: string,
    guardado: EstadoGuardado | null,
    passo: PassoBot,
  ): Promise<{
    passo: PassoBot
    reuniao?: { horario: Intervalo; link: string | null; email: string | null }
  }> {
    const agenda = this.d.agenda
    const fluxo = passo.estado.dialogo?.fluxo

    if (passo.eventos.concluiu && agenda && fluxo) {
      const c = conclusaoDaTriagem(passo.leitura, passo.estado.dialogo?.anotacoes)
      if (c?.resultado !== 'reuniao') return { passo }
      try {
        const oferta = await agenda.livres(ctx.contaId, ctx.fusoHorario)
        if (!oferta) return { passo }
        return {
          passo: oferecerAgenda(passo, fluxo, {
            horarios: oferta.horarios,
            fuso: ctx.fusoHorario,
            nomeAdvogado: oferta.nomeAdvogado,
          }),
        }
      } catch (e) {
        this.log.warn(`[agenda] sem horários na conversa ${conversaId}: ${(e as Error).message}`)
        return { passo }
      }
    }

    const horario = passo.eventos.horarioEscolhido
    if (!horario) return { passo }
    try {
      if (!agenda) throw new Error('Google Agenda não configurado no servidor.')
      const nome = guardado?.bot.nome ?? this.nomes.get(conversaId) ?? 'cliente'
      const email = passo.eventos.email ?? null
      const r = await agenda.marcar(ctx.contaId, horario, {
        // A pessoa é convidada e vê título e descrição: nada do caso (benefício, saúde) e nada
        // interno. O link da conversa no CRM vai só em propriedade privada do evento.
        titulo: `Reunião: ${nome} e ${ctx.nomeEscritorio}`,
        descricao:
          'Conversa online e gratuita, marcada pela Deyzi, assistente virtual do escritório. Entre pelo link do Google Meet no horário marcado.',
        convidado: email,
        privado: { crmConversaId: conversaId },
        fuso: ctx.fusoHorario,
      })
      if (r.marcado) {
        const c = confirmarReuniao(passo.estado, horario, r.link, Boolean(email))
        return {
          passo: { ...passo, estado: c.estado, baloes: c.baloes },
          reuniao: { horario, link: r.link, email },
        }
      }
      return { passo: reoferecerAgenda(passo.estado, r.livres, email ?? undefined) }
    } catch (e) {
      this.log.warn(
        `[agenda] reunião não marcada na conversa ${conversaId}: ${(e as Error).message}`,
      )
      return {
        passo: {
          ...passo,
          estado: { ...passo.estado, etapa: 'triagem', agenda: null },
          baloes: AGENDA.semHorario,
          eventos: { semHorario: true },
        },
      }
    }
  }

  /** Reunião marcada: atividade no atendimento. Sem horário: tarefa para a equipe combinar. */
  private async gravarAgenda(
    ctx: ContextoConta,
    triagemId: string | null,
    passo: PassoBot,
    reuniao?: { horario: Intervalo; link: string | null; email: string | null },
  ) {
    if (!triagemId) return
    const base = { p_conta_id: ctx.contaId, p_usuario_id: ctx.usuarioId, p_triagem_id: triagemId }
    if (reuniao) {
      checar(
        await this.d.db.rpc('bot_atendimento_marcar_reuniao', {
          ...base,
          p_inicio: reuniao.horario.inicio,
          p_email: reuniao.email,
          p_titulo: `Reunião online: ${descreverHorario(reuniao.horario.inicio, ctx.fusoHorario)}`,
          p_descricao: [
            'Marcada pela Deyzi no Google Agenda.',
            reuniao.email
              ? `Convite enviado para ${reuniao.email}.`
              : 'Sem e-mail: só o link pelo WhatsApp.',
            reuniao.link ? `Google Meet: ${reuniao.link}` : 'Sem link do Meet: mandar à pessoa.',
          ].join('\n'),
        }),
      )
    } else if (passo.eventos.semHorario) {
      checar(
        await this.d.db.rpc('bot_atendimento_tarefa_equipe', {
          ...base,
          p_titulo: 'Combinar horário de reunião',
        }),
      )
    }
  }

  /** As palavras-chave não resolveram: a IA tenta extrair o valor e o motor lê de novo. */
  private async tentarIa(estado: EstadoBot, passo: PassoBot, texto: string, config: ConfigTriagem) {
    try {
      const extraido = await this.d.ia!.extrair(passo.pergunta!, texto, config.hoje)
      if (!extraido) return passo
      const outro = responderBot(estado, extraido, config)
      return outro.entendeu ? outro : passo
    } catch (e) {
      this.log.warn(`[bot] IA indisponível: ${(e as Error).message}`)
      return passo
    }
  }

  /** Manda os balões em ordem, com "digitando...". Para se alguém assumir no meio. */
  private async enviar(
    ctx: ContextoConta,
    conversaId: string,
    destino: Destino,
    baloes: readonly string[],
  ) {
    for (const texto of baloes) {
      const agora = await this.statusDa(ctx, conversaId)
      if (agora?.status !== 'bot') return
      const id = await enviarPara(this.d, destino, texto)
      checar(
        await this.d.db.rpc('integracao_atendimento_gravar_mensagem', {
          p_conta_id: ctx.contaId,
          p_usuario_id: ctx.usuarioId,
          p_conversa_id: conversaId,
          p_autor: 'bot',
          p_tipo: 'texto',
          p_conteudo: texto,
          p_midia_caminho: null,
          p_id_externo: id ?? `bot-${randomUUID()}`,
        }),
      )
    }
  }

  private async gravarNoCrm(
    ctx: ContextoConta,
    conversaId: string,
    guardado: EstadoGuardado | null,
    passo: PassoBot,
  ): Promise<EstadoGuardado> {
    const base = { p_conta_id: ctx.contaId, p_usuario_id: ctx.usuarioId }
    const { eventos, leitura } = passo
    const dialogo = passo.estado.dialogo
    let triagemId = guardado?.triagemId ?? null
    let consentimento = guardado?.consentimento ?? false

    if (eventos.nome) {
      checar(
        await this.d.db.rpc('bot_atendimento_nomear_contato', {
          ...base,
          p_conversa_id: conversaId,
          p_nome: eventos.nome,
        }),
      )
    }

    // A pessoa respondeu depois de ler o aviso de privacidade (mostrado num lote anterior).
    if (!consentimento && guardado?.bot.dialogo) {
      checar(
        await this.d.db.rpc('integracao_atendimento_registrar_consentimento', {
          ...base,
          p_conversa_id: conversaId,
          p_finalidade: 'triagem_e_contato',
          p_versao_texto: VERSAO_AVISO_LGPD,
          p_aceito_em: this.agora().toISOString(),
        }),
      )
      consentimento = true
    }

    if (eventos.fluxo) {
      const r = checar(
        await this.d.db.rpc('bot_atendimento_iniciar_triagem', {
          ...base,
          p_conversa_id: conversaId,
          p_roteiro: ROTEIRO_DO_FLUXO[eventos.fluxo],
          p_versao_regras: VERSAO_REGRAS,
          p_etapa_atual: dialogo?.passo ?? 'B0',
          p_servico_nome: BENEFICIO_DO_FLUXO[eventos.fluxo],
        }),
      ) as { triagemId: string }
      triagemId = r.triagemId
    }

    const jaConcluida = guardado?.bot.dialogo?.encerrada ?? false
    if (triagemId && leitura && dialogo && !jaConcluida) {
      checar(
        await this.d.db.rpc('integracao_atendimento_atualizar_triagem', {
          ...base,
          p_triagem_id: triagemId,
          p_etapa_atual: dialogo.passo,
          p_campos: camposDaTriagem(leitura, dialogo.anotacoes, dialogo),
          p_tentativas_invalidas: dialogo.falhas,
        }),
      )
    }

    if (eventos.concluiu && triagemId) {
      const c = conclusaoDaTriagem(leitura, dialogo?.anotacoes)
      if (c) {
        let sensiveis = sensiveisDaTriagem(leitura)
        if (sensiveis.length && !this.d.config.chaveCifra) {
          this.log.warn('[bot] laudo descartado: falta DADOS_SENSIVEIS_CHAVE no .env')
          sensiveis = []
        }
        const titulo =
          c.tituloRetorno ??
          (c.codigo in MOTIVOS
            ? `Retorno da triagem do bot: ${MOTIVOS[c.codigo as keyof typeof MOTIVOS].toLowerCase()}`
            : 'Retorno da triagem do bot')
        checar(
          await this.d.db.rpc('bot_atendimento_concluir', {
            ...base,
            p_triagem_id: triagemId,
            p_desfecho: c.resultado,
            p_motivo: c.motivo,
            p_campos: c.camposAtendimento,
            p_etapa_nome: ETAPA_DO_RESULTADO[c.resultado],
            p_resumo: c.resumo,
            p_retorno_dias: c.retornoEmDias,
            p_retorno_titulo: titulo,
            p_sensiveis: sensiveis,
            p_chave_cifra: this.d.config.chaveCifra || null,
          }),
        )
      }
    }

    if (eventos.passouParaEquipe) {
      checar(
        await this.d.db.rpc('bot_atendimento_passar_para_equipe', {
          ...base,
          p_conversa_id: conversaId,
        }),
      )
    }

    return { bot: semSensivel(passo.estado), triagemId, consentimento }
  }

  private async salvar(
    ctx: ContextoConta,
    conversaId: string,
    estado: EstadoGuardado,
    ate: string,
  ) {
    checar(
      await this.d.db.rpc('bot_atendimento_salvar_estado', {
        p_conta_id: ctx.contaId,
        p_conversa_id: conversaId,
        p_estado: estado,
        p_processado_ate: ate,
      }),
    )
  }

  /** Algo falhou: pede para aguardar, passa para a equipe e não tenta de novo. */
  private async falhar(
    ctx: ContextoConta,
    conversaId: string,
    destino: Destino,
    guardado: EstadoGuardado | null,
    ate: string,
  ) {
    const tentar = async (o: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (e) {
        this.log.error(`[bot] ${o} da conversa ${conversaId}: ${(e as Error).message}`)
      }
    }
    await tentar('aviso de erro', () => this.enviar(ctx, conversaId, destino, WHATSAPP.erroInterno))
    await tentar('passar para a equipe', async () =>
      checar(
        await this.d.db.rpc('bot_atendimento_passar_para_equipe', {
          p_conta_id: ctx.contaId,
          p_usuario_id: ctx.usuarioId,
          p_conversa_id: conversaId,
        }),
      ),
    )
    await tentar('estado', () =>
      this.salvar(
        ctx,
        conversaId,
        {
          bot: semSensivel(passarParaEquipe(guardado?.bot ?? null)),
          triagemId: guardado?.triagemId ?? null,
          consentimento: guardado?.consentimento ?? false,
        },
        ate,
      ),
    )
  }
}

/** Destino da conversa pelo canal dela. */
export function destinoDa(c: {
  canal: Destino['canal']
  numero_whatsapp: string | null
  id_rede: string | null
}): Destino {
  if (c.canal === 'whatsapp') return { canal: 'whatsapp', id: c.numero_whatsapp ?? '' }
  return { canal: c.canal, id: c.id_rede ?? '' }
}

/**
 * Manda um texto pelo canal da conversa. WhatsApp pela Evolution (com "digitando..."),
 * Instagram e Facebook pela Meta. `humanoForaDaJanela`: resposta da equipe depois de 24 h.
 */
export async function enviarPara(
  d: Pick<Dependencias, 'evolution' | 'meta'>,
  destino: Destino,
  texto: string,
  opcoes: { humanoForaDaJanela?: boolean; semDigitando?: boolean } = {},
): Promise<string | null> {
  if (destino.canal === 'whatsapp') {
    return d.evolution.enviarTexto(
      destino.id,
      texto,
      opcoes.semDigitando ? 0 : tempoDigitando(texto),
    )
  }
  if (!d.meta) throw new Error('Instagram/Facebook não configurados no servidor (META_* no .env).')
  if (!opcoes.semDigitando) await d.meta.digitando(destino.canal, destino.id)
  return d.meta.enviarTexto(destino.canal, destino.id, texto, opcoes)
}

/** O laudo (B4) é saúde: não fica no estado (já foi para dado_sensivel). */
function semSensivel(estado: EstadoBot): EstadoBot {
  if (estado.dialogo?.bpc.temLaudo === undefined) return estado
  const { temLaudo: _laudo, ...bpc } = estado.dialogo.bpc
  return { ...estado, dialogo: { ...estado.dialogo, bpc } }
}
