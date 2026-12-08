'use client'

import { Carregando, Selo } from '../../_componentes/ui'
import { useMembros } from '../../_lib/consultas'
import { PAPEIS } from '../../_lib/rotulos'
import { TituloSecao } from './titulo-secao'

// Só leitura no MVP: convite, troca de papel e remoção chegam depois (rotas ainda não existem).

const COR_PAPEL = {
  dono: 'bg-accent text-accent-foreground',
  admin: 'bg-slate-100 text-slate-700',
  membro: 'bg-slate-100 text-slate-700',
}

export function SecaoMembros() {
  const membros = useMembros()
  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Membros"
        sub="Dono faz tudo. Admin não apaga a conta nem transfere a propriedade. Membro não importa, não exporta e não convida."
      />
      {membros.isPending ? (
        <Carregando linhas={3} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-muted-foreground">
                <th className="border-b border-slate-900/[0.08] px-3 py-2">Nome</th>
                <th className="border-b border-slate-900/[0.08] px-3 py-2">E-mail</th>
                <th className="border-b border-slate-900/[0.08] px-3 py-2">Papel</th>
              </tr>
            </thead>
            <tbody>
              {membros.data?.map((m) => (
                <tr key={m.id} className={m.ativo ? undefined : 'opacity-60'}>
                  <td className="border-b border-slate-900/[0.06] px-3 py-2.5 font-semibold">
                    {m.nome}
                  </td>
                  <td className="border-b border-slate-900/[0.06] px-3 py-2.5 text-muted-foreground">
                    {m.sistema ? 'usuário do sistema' : m.email}
                  </td>
                  <td className="border-b border-slate-900/[0.06] px-3 py-2.5">
                    {m.sistema ? (
                      <Selo className="bg-violet-50 text-violet-800">Sistema</Selo>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <Selo className={COR_PAPEL[m.papel]}>{PAPEIS[m.papel]}</Selo>
                        {!m.ativo && <Selo>Desativado</Selo>}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[13px] text-muted-foreground">
        Convidar pessoas, trocar o papel e remover chegam numa próxima versão.
      </p>
    </div>
  )
}
