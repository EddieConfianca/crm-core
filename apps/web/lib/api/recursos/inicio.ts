import { checar, json } from '../resposta'
import { rota } from '../rota'
import { limitesDoDia } from '../datas'

// GET /inicio/resumo (visual grafite + violeta, 18/12): números do Início, sob RLS, no fuso da
// conta. Leads = contatos criados; etapas e triagem = triagens da Deyzi; contratos = negócios
// ganhos (pela data da última atualização, que é quando o negócio foi marcado como ganho).

const DIA = 86_400_000

/** Dia local (AAAA-MM-DD) de um instante no fuso. */
export function diaLocal(instante: string | number | Date, fuso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instante))
}

/** Os últimos `n` dias locais, do mais antigo ao de hoje. */
export function ultimosDias(n: number, fuso: string, agora = Date.now()): string[] {
  return Array.from({ length: n }, (_, i) => diaLocal(agora - (n - 1 - i) * DIA, fuso))
}

/** Os últimos `n` meses locais (AAAA-MM), do mais antigo ao atual. */
export function ultimosMeses(n: number, fuso: string, agora = Date.now()): string[] {
  const [a, m] = diaLocal(agora, fuso).split('-').map(Number) as [number, number]
  return Array.from({ length: n }, (_, i) => {
    const total = a * 12 + (m - 1) - (n - 1 - i)
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
  })
}

/** Início (ISO UTC) do dia local `aaaa-mm-dd` no fuso. */
function inicioDoDia(dia: string, fuso: string): string {
  return limitesDoDia(fuso, Date.parse(`${dia}T12:00:00Z`)).inicio
}

interface Linhas {
  contatos: { criado_em: string }[]
  triagens: { desfecho: string; criado_em: string; concluida_em: string | null }[]
  ganhos: { atualizado_em: string }[]
}

/** Monta o resumo a partir das linhas já filtradas por período (função pura, testada). */
export function montarResumo(l: Linhas, fuso: string, agora = Date.now()) {
  const dias = ultimosDias(14, fuso, agora)
  const semana = new Set(dias.slice(7))
  const porDiaLocal = new Map<string, number>()
  for (const c of l.contatos) {
    const d = diaLocal(c.criado_em, fuso)
    porDiaLocal.set(d, (porDiaLocal.get(d) ?? 0) + 1)
  }
  const porDia = dias.slice(7).map((dia) => ({ dia, total: porDiaLocal.get(dia) ?? 0 }))
  const anterior = dias.slice(0, 7).reduce((s, d) => s + (porDiaLocal.get(d) ?? 0), 0)

  const etapas = { emTriagem: 0, reuniao: 0, equipe: 0, fora: 0 }
  let concluidas = 0
  let minutos = 0
  for (const t of l.triagens) {
    if (t.concluida_em) {
      concluidas++
      minutos += (Date.parse(t.concluida_em) - Date.parse(t.criado_em)) / 60_000
    }
    if (!semana.has(diaLocal(t.criado_em, fuso))) continue
    if (t.desfecho === 'reuniao') etapas.reuniao++
    else if (t.desfecho === 'humano') etapas.equipe++
    else if (t.desfecho === 'desqualificado') etapas.fora++
    else etapas.emTriagem++
  }

  const meses = ultimosMeses(6, fuso, agora)
  const porMesLocal = new Map<string, number>()
  for (const g of l.ganhos) {
    const m = diaLocal(g.atualizado_em, fuso).slice(0, 7)
    porMesLocal.set(m, (porMesLocal.get(m) ?? 0) + 1)
  }
  const porMes = meses.map((mes) => ({ mes, total: porMesLocal.get(mes) ?? 0 }))

  return {
    leads: { total: porDia.reduce((s, d) => s + d.total, 0), anterior, porDia, etapas },
    triagem: {
      total: l.triagens.length,
      concluidas,
      percentual: l.triagens.length ? Math.round((concluidas / l.triagens.length) * 100) : null,
      minutosMedio: concluidas ? Math.round(minutos / concluidas) : null,
    },
    contratos: {
      porMes,
      mesAtual: porMes.at(-1)!.total,
      mesAnterior: porMes.at(-2)!.total,
    },
  }
}

export const resumo = rota(async ({ ctx }) => {
  const fuso = ctx.conta.fusoHorario
  const agora = Date.now()
  const desde14 = inicioDoDia(ultimosDias(14, fuso, agora)[0]!, fuso)
  const desde30 = inicioDoDia(ultimosDias(30, fuso, agora)[0]!, fuso)
  const desdeMes = inicioDoDia(`${ultimosMeses(6, fuso, agora)[0]!}-01`, fuso)

  const [contatos, triagens, ganhos] = await Promise.all([
    ctx.supabase
      .from('contato')
      .select('criado_em')
      .is('deletado_em', null)
      .gte('criado_em', desde14)
      .limit(10_000),
    ctx.supabase
      .from('triagem')
      .select('desfecho, criado_em, concluida_em')
      .gte('criado_em', desde30)
      .limit(10_000),
    ctx.supabase
      .from('negocio')
      .select('atualizado_em')
      .eq('status', 'ganho')
      .is('deletado_em', null)
      .gte('atualizado_em', desdeMes)
      .limit(10_000),
  ])
  return json(
    montarResumo(
      {
        contatos: checar(contatos) as Linhas['contatos'],
        triagens: checar(triagens) as Linhas['triagens'],
        ganhos: checar(ganhos) as Linhas['ganhos'],
      },
      fuso,
      agora,
    ),
  )
})
