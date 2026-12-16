// Agenda da Deyzi (E12, 16/12): busca os horários livres na agenda do advogado escolhida em
// Configurações e cria a reunião quando a pessoa escolhe. Quem escolhe os horários é
// @crmcore/juridico (horariosLivres), nunca a IA. Roda com service_role; a conta vem do bot.

import {
  AGENDA_PADRAO,
  horariosLivres,
  janelaDaAgenda,
  validarConfigAgenda,
  type ConfigAgenda,
  type Intervalo,
} from '@crmcore/juridico'
import { checar } from '../api/resposta'
import type { Supabase } from '../api/supabase'
import type { EventoNovo, Google } from './google'

export interface DependenciasAgenda {
  db: Supabase
  google: Google
  /** DADOS_SENSIVEIS_CHAVE: a mesma que cifra CPF e laudo cifra o token do Google. */
  chaveCifra: string
  agora?: () => Date
  log?: Pick<Console, 'warn'>
}

interface AgendaDoBot {
  integracaoId: string
  usuarioId: string
  nome: string
  horarios: Partial<ConfigAgenda> | null
}

export interface Oferta {
  integracaoId: string
  nomeAdvogado: string
  horarios: Intervalo[]
}

/** Horários da conta por cima do padrão; configuração inválida volta ao padrão. */
export function configDaAgenda(
  salvo: Partial<ConfigAgenda> | null,
  log?: Pick<Console, 'warn'>,
): ConfigAgenda {
  const c = { ...AGENDA_PADRAO, ...(salvo ?? {}) }
  try {
    validarConfigAgenda(c)
    return c
  } catch (e) {
    log?.warn(`[agenda] horários salvos inválidos, usando o padrão: ${(e as Error).message}`)
    return AGENDA_PADRAO
  }
}

export class AgendaDaDeyzi {
  private readonly agora: () => Date
  constructor(private readonly d: DependenciasAgenda) {
    this.agora = d.agora ?? (() => new Date())
  }

  private async agendaDoBot(contaId: string): Promise<AgendaDoBot | null> {
    return checar(
      await this.d.db.rpc('agenda_do_bot', { p_conta_id: contaId }),
    ) as AgendaDoBot | null
  }

  private async token(contaId: string, integracaoId: string) {
    const t = checar(
      await this.d.db.rpc('agenda_google_token', {
        p_conta_id: contaId,
        p_integracao_id: integracaoId,
        p_chave_cifra: this.d.chaveCifra,
      }),
    ) as { refreshToken: string; calendarId: string } | null
    if (!t) throw new Error('Agenda do Google desconectada.')
    return t
  }

  private async calcular(
    contaId: string,
    integracaoId: string,
    fuso: string,
    config: ConfigAgenda,
  ) {
    const t = await this.token(contaId, integracaoId)
    const agora = this.agora()
    const janela = janelaDaAgenda({ agora, fuso, config })
    const ocupados = await this.d.google.ocupados(t.refreshToken, t.calendarId, janela)
    return horariosLivres({ agora, fuso, ocupados, config })
  }

  /** Horários para oferecer; `null` sem agenda da Deyzi conectada ou sem horário livre. */
  async livres(contaId: string, fuso: string): Promise<Oferta | null> {
    if (!this.d.chaveCifra) return null
    const a = await this.agendaDoBot(contaId)
    if (!a) return null
    const config = configDaAgenda(a.horarios, this.d.log)
    const horarios = await this.calcular(contaId, a.integracaoId, fuso, config)
    if (!horarios.length) return null
    return { integracaoId: a.integracaoId, nomeAdvogado: a.nome, horarios }
  }

  /**
   * Confere de novo se o horário está livre e cria o evento com Google Meet. Se alguém ocupou
   * o horário no meio do caminho, devolve os livres de agora.
   */
  async marcar(
    contaId: string,
    horario: Intervalo,
    evento: Omit<EventoNovo, 'inicio' | 'fim'>,
  ): Promise<{ marcado: true; link: string | null } | { marcado: false; livres: Intervalo[] }> {
    const a = await this.agendaDoBot(contaId)
    if (!a) throw new Error('Nenhuma agenda da Deyzi conectada.')
    const t = await this.token(contaId, a.integracaoId)
    const ocupados = await this.d.google.ocupados(t.refreshToken, t.calendarId, horario)
    const inicio = Date.parse(horario.inicio)
    const fim = Date.parse(horario.fim)
    const livre = !ocupados.some((o) => inicio < Date.parse(o.fim) && Date.parse(o.inicio) < fim)
    if (!livre || inicio <= this.agora().getTime()) {
      const config = configDaAgenda(a.horarios, this.d.log)
      return {
        marcado: false,
        livres: await this.calcular(contaId, a.integracaoId, evento.fuso, config),
      }
    }
    const r = await this.d.google.criarEvento(t.refreshToken, t.calendarId, {
      ...evento,
      inicio: horario.inicio,
      fim: horario.fim,
    })
    return { marcado: true, link: r.link }
  }
}
