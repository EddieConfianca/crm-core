# ColaresJur — Roteiros do chatbot de triagem

Nov 28, 2026 · @Jonas

Roteiros de triagem do WhatsApp definidos pelo escritório, guardados como base para construir o chatbot. As regras de cada fluxo estão como foram passadas; sugestões de ajuste ficam separadas, na última seção.

## Como usar

Cada fluxo termina num de três desfechos. Os códigos (M1, B1, A1) identificam cada passo para a configuração do bot.

| Desfecho | O que o bot faz |
| --- | --- |
| **Marcar reunião** | Oferece horários com o advogado e registra o lead no CRM como qualificado |
| **Desqualificado** | Encerra com mensagem educada e registra o motivo no CRM |
| **Coletar documentos** | Pede os arquivos e salva na pasta do cliente |

O fluxo começa pela leitura da primeira mensagem: o bot identifica o assunto (maternidade, BPC/autismo, aposentadoria) e abre o roteiro correspondente.

## Fluxo 1 — Salário-maternidade

**M1.** Está grávida ou o filho já nasceu?

- Está grávida → M2
- Já nasceu → M5

**Ramo gestante**

1. **M2.** Qual a data prevista do parto?
2. **M3.** Você já trabalhou de carteira assinada?
   - Sim → M4
   - Não → **marcar reunião** (pode ter direito pagando uma guia no INSS)
3. **M4.** Qual a data da última demissão? → análise do período de graça (PG), com a data prevista do parto

**Ramo filho já nascido**

1. **M5.** Seu filho(a) tem até 5 anos?
   - Sim → M6
2. **M6.** Na época em que estava grávida, você trabalhava de carteira assinada?
   - Sim → M7
3. **M7.** Qual a data da demissão?
   - Informou a data → análise do período de graça (PG)
   - Não informou, foi avulso ou ainda não foi demitida → **desqualificado**

**PG — Análise do período de graça.** Compara a data do nascimento (fato gerador) com a data da última demissão de carteira assinada.

| Fato gerador em até… após a demissão | Pergunta extra | Resultado |
| --- | --- | --- |
| 12 meses | — | **Marcar reunião** |
| 24 meses | Recebeu seguro-desemprego dessa demissão? | Sim → **marcar reunião**. Não → perguntar tempo total de carteira: 10 anos ou mais → **marcar reunião** |
| 36 meses | Recebeu seguro-desemprego? E quantos anos de carteira tem? | Seguro-desemprego **e** 10 anos ou mais → **marcar reunião** |

[conteúdo incorporado: salário-maternidade · 2 ramos e análise do período de graça]

Os dois ramos terminam na mesma análise PG; só a falta de carteira na gestação (M3) leva direto à reunião.

## Fluxo 2 — BPC/LOAS criança autista

**B0. Leitura da mensagem.** Se o assunto for auxílio para criança autista ou no espectro autista, segue o formulário.

1. **B1.** Quantas pessoas moram na sua casa?
2. **B2.** Quanto entra de dinheiro na sua casa por mês?
   - Bot calcula a renda por pessoa = B2 ÷ B1
   - Acima de R$ 405 → **desqualificado**
   - Igual ou abaixo de R$ 405 → B3
3. **B3.** Recebe Bolsa Família? (sim ou não, segue para B4)
4. **B4.** A criança já tem diagnóstico ou laudo médico de autismo?
   - Sim → **marcar reunião**
   - Não → **desqualificado**

## Fluxo 3 — Análise preliminar de aposentadoria

**A1. Coletar documentos:** RG, CPF, comprovante de residência e CNIS. Com os arquivos recebidos, o caso vai para análise do advogado.

## Pontos para validar antes de pôr no ar

Os roteiros acima ficam como o escritório definiu. Abaixo, lacunas que o bot precisa resolver e sugestões para decisão do advogado responsável.

| # | Passo | Ponto | Sugestão |
| --- | --- | --- | --- |
| 1 | M3 | Gestante que ainda trabalha de carteira não tem caminho; o benefício dela é pago pela empresa | Perguntar “Está trabalhando de carteira agora?”; se sim, mensagem orientativa e encerrar |
| 2 | M4 | O roteiro não diz o que fazer após a data de demissão | Considerei que segue para a análise PG com a data prevista do parto: confirmar |
| 3 | M6 | “Trabalhava de carteira na época da gravidez” exclui quem foi demitida pouco antes de engravidar e ainda estava no período de graça no parto | Usar a mesma pergunta do ramo gestante: “Já trabalhou de carteira? Data da última demissão?” |
| 4 | M6 = não | Sem desfecho definido (MEI, contribuinte individual, trabalhadora rural) | Mesmo tratamento do M3 = não: marcar reunião |
| 5 | M5 = não | Sem desfecho definido para filho com mais de 5 anos | Desqualificado: confirmar |
| 6 | M7 | “Avulso” pode ser lido como bico, mas a trabalhadora avulsa da lei (porto, sindicato) é segurada do INSS | Trocar por “trabalho sem registro” no texto do bot |
| 7 | M7 | “Ainda não foi demitida” não significa falta de direito: o benefício é pago pela empresa | Mensagem de encerramento explica isso, sem dizer “você não tem direito” |
| 8 | PG | A qualidade de segurado só se perde no 16º dia do 2º mês após o fim do prazo ([Jornal Contábil](https://jornalcontabil.com.br/noticia/inss-qualidade-de-segurado-periodo-de-graca-e-carencia-tudo-para-nao-ter-seu-beneficio-negado/amp/)), o que acrescenta cerca de 1 mês e 15 dias a cada faixa ([IEPREV](https://www.ieprev.com.br/blog/qualidade-de-segurado-e-periodo-de-graca-no-inss-guia-pratico-atualizado)) | Calcular com a data real de perda, ou mandar para reunião todo caso até 2 meses além da faixa |
| 9 | PG | “10 anos de carteira”: a lei fala em mais de 120 contribuições sem perda da qualidade de segurado ([Previdenciarista](https://previdenciarista.com/blog/periodos-de-graca-entenda-como-manter-qualidade-de-segurado-com-o-inss/)) | O bot pergunta “10 anos ou mais” e o advogado confirma no CNIS |
| 10 | PG | Sem desfecho para quem passou de 36 meses ou respondeu “não” nas faixas de 24 e 36 meses | Desqualificado: confirmar |
| 11 | B2/B3 | Desde o Decreto 12.534/2025, o Bolsa Família entra no cálculo da renda do BPC no INSS ([Migalhas](https://www.migalhas.com.br/depeso/460160/o-beneficio-de-prestacao-continuada-e-o-decreto-12-534-25)); há juízes afastando o decreto e excluindo o valor ([TRF3](https://web.trf3.jus.br/noticias-sjsp/Noticiar/ExibirNoticia/1891-bolsa-familia-nao-deve-integrar-calculo-da-renda-familiar)) | Perguntar a renda sem o Bolsa Família e o valor do Bolsa Família em separado. Se só passar do limite por causa dele, marcar reunião (tese judicial) |
| 12 | B1 | “Quantas pessoas moram na casa” pode incluir quem não entra na conta. A família do BPC é requerente, cônjuge, pais (ou padrasto/madrasta), irmãos e filhos solteiros e menores tutelados sob o mesmo teto ([Decreto 6.214, art. 4º](https://www.legjur.com/legislacao/art/dec_00062142007-4)) | Pergunta guiada: “Quem mora com a criança?”, com opções |
| 13 | B2 | R$ 405 vale para 2026 (1/4 de R$ 1.621 = R$ 405,25) | Guardar o limite como parâmetro e atualizar todo janeiro |
| 14 | B4 | Sem laudo, o lead é descartado, mas pode virar cliente depois | Encerrar orientando a buscar a avaliação e agendar retorno em 60 dias |
| 15 | A1 | Pedir RG e CPF pelo WhatsApp exige aviso de privacidade (LGPD) | Mensagem de consentimento antes de pedir documentos. Nunca pedir a senha do gov.br; enviar um passo a passo para a própria cliente baixar o CNIS |
