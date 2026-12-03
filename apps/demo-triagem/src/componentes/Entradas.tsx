import type { CampoBpc, CampoMaternidade } from '@crmcore/regras'
import type { EntradaBpc, EntradaMaternidade } from '../estado'
import { OPCOES, PERGUNTA_BPC, PERGUNTA_MATERNIDADE } from '../mensagens'
import { BotoesRapidos, CampoData, CampoInteiro, CampoValor, SimNao } from './Controles'
import { PartesRenda } from './PartesRenda'
import { SeletorFamilia } from './SeletorFamilia'

type SemRepetir = Exclude<EntradaMaternidade, { repetir: true }>

/** Controle de resposta para o campo que o motor pediu (maternidade). */
export function EntradaParaMaternidade({
  campo,
  hoje,
  responder,
  naoSabeDataParto,
}: {
  campo: CampoMaternidade
  hoje: string
  responder: (e: SemRepetir) => void
  naoSabeDataParto: () => void
}) {
  const rotulo = PERGUNTA_MATERNIDADE[campo]
  switch (campo) {
    case 'situacao':
      return (
        <BotoesRapidos
          opcoes={(['gestante', 'nascido'] as const).map((valor) => ({
            rotulo: OPCOES.situacao[valor],
            aoEscolher: () => responder({ campo, valor }),
          }))}
        />
      )
    case 'dataPrevistaParto':
      return (
        <CampoData
          rotulo={rotulo}
          min={hoje}
          aoEnviar={(valor) => responder({ campo, valor })}
          extras={[{ rotulo: OPCOES.naoSei, aoEscolher: naoSabeDataParto }]}
        />
      )
    case 'mesesGestacao':
      return (
        <BotoesRapidos
          opcoes={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((valor) => ({
            rotulo: valor === 0 ? OPCOES.mesesMenosDeUm : OPCOES.meses(valor),
            aoEscolher: () => responder({ campo, valor }),
          }))}
        />
      )
    case 'dataNascimento':
      return (
        <CampoData rotulo={rotulo} max={hoje} aoEnviar={(valor) => responder({ campo, valor })} />
      )
    case 'demissao':
      return (
        <CampoData
          rotulo={rotulo}
          max={hoje}
          aoEnviar={(data) => responder({ campo, valor: { tipo: 'data', data } })}
          extras={[
            {
              rotulo: OPCOES.demissao.naoDemitida,
              aoEscolher: () => responder({ campo, valor: { tipo: 'nao_demitida' } }),
            },
            {
              rotulo: OPCOES.demissao.avulso,
              aoEscolher: () => responder({ campo, valor: { tipo: 'avulso' } }),
            },
            {
              rotulo: OPCOES.demissao.naoInformou,
              aoEscolher: () => responder({ campo, valor: { tipo: 'nao_informou' } }),
            },
          ]}
        />
      )
    case 'atividadeSemCarteira':
      return (
        <BotoesRapidos
          opcoes={(['mei', 'autonoma', 'rural', 'nenhuma'] as const).map((valor) => ({
            rotulo: OPCOES.atividade[valor],
            aoEscolher: () => responder({ campo, valor }),
          }))}
        />
      )
    case 'anosCarteira':
      return (
        <CampoInteiro
          rotulo={rotulo}
          placeholder={OPCOES.anosPlaceholder}
          max={60}
          aoEnviar={(valor) => responder({ campo, valor })}
        />
      )
    case 'filhoAte5Anos':
    case 'jaTrabalhouCarteira':
    case 'recebeuSeguroDesemprego':
      return <SimNao aoResponder={(valor) => responder({ campo, valor })} />
  }
}

/** Controle de resposta para o campo que o motor pediu (BPC). */
export function EntradaParaBpc({
  campo,
  responder,
}: {
  campo: CampoBpc
  responder: (e: EntradaBpc) => void
}) {
  switch (campo) {
    case 'familia':
      return <SeletorFamilia aoEnviar={(valor) => responder({ campo, valor })} />
    case 'rendaFamiliar':
      return (
        <CampoValor
          rotulo={PERGUNTA_BPC[campo]}
          aoEnviar={(valor) => responder({ campo, valor })}
          extras={[
            { rotulo: OPCOES.naoSei, aoEscolher: () => responder({ campo, valor: 'nao_sabe' }) },
          ]}
        />
      )
    case 'rendaPorPartes':
      return <PartesRenda aoEnviar={(valor) => responder({ campo, valor })} />
    case 'recebeBolsaFamilia':
    case 'temLaudo':
      return <SimNao aoResponder={(valor) => responder({ campo, valor })} />
  }
}
