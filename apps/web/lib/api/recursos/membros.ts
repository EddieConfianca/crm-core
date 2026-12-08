import { camelizar } from '../caso'
import { checar, json } from '../resposta'
import { rota } from '../rota'

// GET /membros: usuários da conta, sob RLS (select_usuario = mesma conta). Só leitura no MVP;
// convite, papel e remoção ficam para depois (docs/core/endpoints-api.md, Membros).

/** Usuário de sistema (o "Bot" do seed da conta): e-mail bot@sistema.<slug>.local. */
const SISTEMA = /@sistema\.[^@]+\.local$/i

const ORDEM_PAPEL = { dono: 0, admin: 1, membro: 2 } as const

export const listar = rota(async ({ ctx }) => {
  const linhas = checar(
    await ctx.supabase
      .from('usuario')
      .select('id, nome, email, papel, ativo, criado_em')
      .order('nome', { ascending: true }),
  ) as { email: string; papel: keyof typeof ORDEM_PAPEL; ativo: boolean }[]
  const data = [...linhas]
    .sort(
      (a, b) =>
        Number(SISTEMA.test(a.email)) - Number(SISTEMA.test(b.email)) ||
        ORDEM_PAPEL[a.papel] - ORDEM_PAPEL[b.papel],
    )
    .map((l) => ({ ...camelizar<Record<string, unknown>>(l), sistema: SISTEMA.test(l.email) }))
  return json({ data })
})
