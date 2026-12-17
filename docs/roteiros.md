# ColaresJur — Roteiros do chatbot de triagem

Nov 28, 2026 · @Jonas

Roteiros de triagem do WhatsApp definidos pelo escritório, guardados como base para construir o chatbot. As regras de cada fluxo estão como foram passadas; sugestões de ajuste ficam separadas, na última seção.

## Como usar

Cada fluxo termina num destes desfechos. Os códigos (M1, B1, A1) identificam cada passo para a configuração do bot.

| Desfecho | O que o bot faz |
| --- | --- |
| **Marcar reunião** | Oferece horários com o advogado e registra o lead no CRM como qualificado |
| **Desqualificado** | Encerra com mensagem educada e registra o motivo no CRM |
| **Orientar empresa** | Explica que o benefício é pago pela empresa, orienta voltar se a empresa não pagar e encerra |
| **Encaminhar a humano** | O bot não decide; a conversa passa para uma pessoa do escritório |
| **Coletar documentos** | Pede os arquivos e salva na pasta do cliente |

Além do desfecho, o motor de regras (`packages/regras`) devolve uma lista de **tags** que o CRM aplica no lead, e às vezes um **retorno em dias** para agendar.

O fluxo começa pela leitura da primeira mensagem: o bot identifica o assunto (maternidade, BPC/autismo, aposentadoria) e abre o roteiro correspondente.

## Fluxo 1 — Salário-maternidade

**M1.** Está grávida ou o filho já nasceu?

- Está grávida → M2
- Já nasceu → M5

**Ramo gestante**

1. **M2.** Qual a data prevista do parto?
   - Informou → M3
   - Não informou → perguntar de novo; se não souber → M2a
2. **M2a.** Com quantos meses de gestação você está hoje?
   - Bot estima a data do parto = hoje + (9 − meses) meses, segue para M3 e marca a tag `reabordar_data_estimada` (confirmar a data depois)
3. **M3.** Você já trabalhou de carteira assinada?
   - Sim → M4
   - Não → **marcar reunião** (pode ter direito pagando uma guia no INSS)
4. **M4.** Qual a data da última demissão?
   - Informou a data → análise do período de graça (PG), com a data prevista (ou estimada) do parto
   - Ainda trabalha de carteira (não foi demitida) → **orientar empresa**
   - Não informou → **encaminhar a humano**

**Ramo filho já nascido**

1. **M5.** Seu filho(a) tem até 5 anos?
   - Sim → M5a
   - Não → **desqualificado**
2. **M5a.** Qual a data de nascimento do seu filho(a)? (fato gerador da PG)
3. **M6.** Você já trabalhou de carteira assinada? (Quem foi demitida antes de engravidar pode estar no período de graça no parto: Decreto 3.048, art. 97, parágrafo único.)
   - Sim → M7
   - Não → M6a
4. **M6a.** Na gravidez, você era MEI, autônoma ou trabalhadora rural?
   - MEI, autônoma ou rural → registra a resposta e **marcar reunião**
   - Nenhuma dessas → **desqualificado**, motivo `sem_qualidade_segurada`: sem vínculo com o INSS quando o bebê nasceu. A mensagem explica isso com cuidado e orienta que, numa próxima gravidez, pagar a guia do INSS como facultativa antes do parto garante o benefício (decisão de 02/12)
5. **M7.** Qual a data da última demissão?
   - Informou data anterior ao nascimento → análise do período de graça (PG), com a data de nascimento
   - Informou data no dia do nascimento ou depois → M7a (decisão de 02/12)
   - Não informou, trabalho sem registro ou ainda não foi demitida → **desqualificado**. A mensagem diz "trabalho sem registro", não "avulso"; para quem não foi demitida, explica que o benefício é pago pela empresa, sem dizer "você não tem direito"
6. **M7a.** Quando o bebê nasceu, você estava trabalhando de carteira assinada?
   - Sim → M7b
   - Não (estava sem carteira no nascimento) → M7c
7. **M7b.** Você tirou a licença-maternidade e recebeu normalmente pela empresa?
   - Sim → **desqualificado**, motivo `licenca_ja_recebida`
   - Não → **marcar reunião**, motivo e tag `licenca_nao_paga`
8. **M7c.** Qual foi a data de saída do último emprego de carteira antes do nascimento?
   - Data anterior ao nascimento → análise do período de graça (PG) com essa data e a data de nascimento
   - Data no dia do nascimento ou depois → perguntar de novo

**PG — Análise do período de graça.** Compara o fato gerador (data do nascimento ou data prevista do parto) com a data da última demissão de carteira assinada. A qualidade de segurada só se perde no **16º dia do 2º mês após o fim do prazo** (Lei 8.213, art. 15, § 4º); o motor calcula essa data real.

| Prazo após a demissão | Pergunta extra | Resultado |
| --- | --- | --- |
| 12 meses | — | **Marcar reunião** |
| 24 meses | Recebeu seguro-desemprego dessa demissão? | Sim → **marcar reunião**. Não → perguntar tempo total de carteira: 10 anos ou mais → **marcar reunião**; menos → **desqualificado** |
| 36 meses | Recebeu seguro-desemprego? E quantos anos de carteira tem? | Seguro-desemprego **e** 10 anos ou mais → **marcar reunião**; senão → **desqualificado** |
| Além de 36 meses | — | **Desqualificado** |

- O bot só faz as perguntas extras quando a resposta muda o desfecho.
- "10 anos de carteira" é a pergunta do bot para as 120 contribuições da lei; o advogado confirma no CNIS.
- Ramo filho já nascido: saída no dia do nascimento ou depois → M7a a M7c (decisão de 02/12). Ramo gestante: demissão no dia da data prevista (ou estimada) do parto ou depois → **encaminhar a humano**, motivo `demissao_apos_fato_gerador`, sem tag.

[conteúdo incorporado: salário-maternidade · 2 ramos e análise do período de graça]

Os dois ramos terminam na mesma análise PG; só a falta de carteira (M3, e M6a com MEI, autônoma ou rural) leva direto à reunião.

## Fluxo 2 — BPC/LOAS criança autista

**B0. Leitura da mensagem.** Se o assunto for auxílio para criança autista ou no espectro autista, segue o formulário.

1. **B1.** Quem mora com a criança? (pergunta guiada, com opções)
   - Contam, além da criança, se morarem na mesma casa: cônjuge; pai e mãe (padrasto ou madrasta só na falta de um deles, no máximo 2 nessa posição); irmãos solteiros; filhos e enteados solteiros; menores tutelados (Lei 8.742, art. 20, § 1º; Decreto 6.214, art. 4º)
   - Outras pessoas (avó, tio, irmão casado) não entram na conta
2. **B2.** Quanto entra de dinheiro na sua casa por mês? (com o Bolsa Família)
   - Informou → B3
   - Não sabe → B2a
3. **B2a.** Perguntar por partes: quem trabalha e quanto ganha; alguém recebe benefício ou pensão, e quanto
   - Estimou → bot soma as partes e usa como renda do B2 → B3
   - Não conseguiu estimar → B3 e depois **encaminhar a humano**, com a tag `renda_desconhecida`
4. **B3.** Recebe Bolsa Família? (perguntado antes do desfecho de renda; se sim, marca a tag `bpc_bolsa_familia`)
   - Bot calcula a renda por pessoa = renda ÷ pessoas do B1
   - Acima de 1/4 do salário mínimo (R$ 405,25 em 2026) → **desqualificado**
   - Igual ou abaixo → B4
5. **B4.** A criança já tem diagnóstico ou laudo médico de autismo?
   - Sim → **marcar reunião**
   - Não → **desqualificado**, orientando buscar a avaliação, com retorno agendado em 60 dias

O salário mínimo é parâmetro da configuração, atualizado todo janeiro.

## Fluxo 3 — Planejamento previdenciário

Roteiro de 16/12, pedido do dono (substitui a "análise preliminar de aposentadoria" com coleta de
documentos: pedir extrato logo de cara espanta, as pessoas somem).

**Por que existe:** a pessoa com 50 e poucos anos e quase 30 de contribuição acha que já tem
direito, pede sozinha no INSS e recebe menos do que deveria. O planejamento escolhe, entre as regras
(transições e permanente), a mais vantajosa. Serve também para quem aposenta daqui a décadas e quer
saber quanto e com que valor contribuir para chegar a uma renda que faça sentido.

**Conversa da Deyzi (informal, sem documento, sem preço, sem estimativa):**

1. **P1.** Quantos anos você tem? (16 a 100; fora disso pergunta de novo)
2. **P2.** Mais ou menos quantos anos já contribuiu para o INSS? (estimativa da pessoa; "não sei"
   vale; mais que a idade menos 14 pergunta de novo)
3. **P3.** Já trabalhou como servidor público? (sim, não ou não sei; regime próprio: a equipe avalia)

Com as três respostas: **marcar reunião**, sempre. Ninguém é descartado (o escritório quer atender
também quem aposenta daqui a 30 anos) e a ocupação atual não é perguntada: o auxiliar de portaria de
hoje pode ter 20 anos de banco com salário alto. Tarefa "Entrar em contato: planejamento
previdenciário" no mesmo dia; as respostas vão na nota da triagem.

**Para a equipe (quem vende é a equipe, não o bot):**

| Produto | Valor | O que entrega |
| --- | --- | --- |
| Relatório preliminar | R$ 300 | Sucinto, a partir do extrato de contribuições importado no sistema de cálculo: tempo de contribuição e idade em anos, meses e dias; cada regra com seus requisitos, se já preenche ou o que falta; pendências apontadas sem resolver |
| Relatório completo | R$ 2.000 (R$ 2.300 com o preliminar) | Minucioso: pendências no histórico, contribuições abaixo do mínimo a complementar, regularização, retorno do investimento (quanto já pagou e quanto volta) e contribuição futura para ajustar a renda mensal inicial |

O preliminar é o gancho para o completo. Abordagem: ganhar confiança primeiro, entender o cenário,
e só com a pessoa à vontade vender o relatório e pedir o extrato. Público forte: 40 a 50 anos,
servidor público e bancário (a campanha de 16/12 está em 48 a 62 anos: revisar junto com a correção
da localização para Manaus + 40 km).

## Estado em 13/12/2026

Os roteiros 1 e 2 estão no ar pela Deyzi desde 09/12 (motor em `packages/regras`, diálogo e textos
em `packages/juridico/src/triagem`). Textos aprovados pelo dono: abertura com saudação da Deyzi e as
opções 1 (salário-maternidade) e 2 (BPC/LOAS), aviso LGPD curto em balão separado (lacuna 15:
resolvida, versão `2026-12-09.2`), retorno em 60 dias "com laudo" (lacuna 14). Pendentes: funis
separados por benefício, mensagem final mais chamativa com opções de agenda e base de
conhecimento para dúvidas fora do roteiro.

## Pontos para validar antes de pôr no ar

Lacunas levantadas na primeira versão dos roteiros e as decisões do advogado responsável em 01/12 (com as revisões de 02/12 no ponto 4 e na lacuna B). Os fluxos acima já incorporam as decisões.

| # | Passo | Ponto | Sugestão | Decisão (01/12) |
| --- | --- | --- | --- | --- |
| 1 | M3 | Gestante que ainda trabalha de carteira não tem caminho; o benefício dela é pago pela empresa | Perguntar “Está trabalhando de carteira agora?”; se sim, mensagem orientativa e encerrar | No M4, "ainda não foi demitida" → **orientar empresa** (pago pela empresa; voltar se a empresa não pagar) |
| 2 | M4 | O roteiro não diz o que fazer após a data de demissão | Considerei que segue para a análise PG com a data prevista do parto: confirmar | Confirmado. M2 sem data: perguntar de novo; sem saber, M2a (meses de gestação), data estimada e tag `reabordar_data_estimada`. M4 sem data → humano |
| 3 | M6 | “Trabalhava de carteira na época da gravidez” exclui quem foi demitida pouco antes de engravidar e ainda estava no período de graça no parto | Usar a mesma pergunta do ramo gestante: “Já trabalhou de carteira? Data da última demissão?” | Aceita (Decreto 3.048, art. 97, parágrafo único). PG com a data de nascimento |
| 4 | M6 = não | Sem desfecho definido (MEI, contribuinte individual, trabalhadora rural) | Mesmo tratamento do M3 = não: marcar reunião | Nova pergunta M6a (MEI, autônoma ou rural), registra a resposta → reunião; "nenhuma" → tag `m6a_nenhuma`. **Revisto em 02/12:** "nenhuma" → desqualificado, motivo `sem_qualidade_segurada`, sem tag |
| 5 | M5 = não | Sem desfecho definido para filho com mais de 5 anos | Desqualificado: confirmar | Desqualificado |
| 6 | M7 | “Avulso” pode ser lido como bico, mas a trabalhadora avulsa da lei (porto, sindicato) é segurada do INSS | Trocar por “trabalho sem registro” no texto do bot | Desqualificado, motivo `trabalho_sem_registro` |
| 7 | M7 | “Ainda não foi demitida” não significa falta de direito: o benefício é pago pela empresa | Mensagem de encerramento explica isso, sem dizer “você não tem direito” | Desqualificado, motivo `ainda_empregada` |
| 8 | PG | A qualidade de segurado só se perde no 16º dia do 2º mês após o fim do prazo ([Jornal Contábil](https://jornalcontabil.com.br/noticia/inss-qualidade-de-segurado-periodo-de-graca-e-carencia-tudo-para-nao-ter-seu-beneficio-negado/amp/)), o que acrescenta cerca de 1 mês e 15 dias a cada faixa ([IEPREV](https://www.ieprev.com.br/blog/qualidade-de-segurado-e-periodo-de-graca-no-inss-guia-pratico-atualizado)) | Calcular com a data real de perda, ou mandar para reunião todo caso até 2 meses além da faixa | Calcular com a data real de perda |
| 9 | PG | “10 anos de carteira”: a lei fala em mais de 120 contribuições sem perda da qualidade de segurado ([Previdenciarista](https://previdenciarista.com/blog/periodos-de-graca-entenda-como-manter-qualidade-de-segurado-com-o-inss/)) | O bot pergunta “10 anos ou mais” e o advogado confirma no CNIS | Aceita |
| 10 | PG | Sem desfecho para quem passou de 36 meses ou respondeu “não” nas faixas de 24 e 36 meses | Desqualificado: confirmar | Desqualificado |
| 11 | B2/B3 | Desde o Decreto 12.534/2025, o Bolsa Família entra no cálculo da renda do BPC no INSS ([Migalhas](https://www.migalhas.com.br/depeso/460160/o-beneficio-de-prestacao-continuada-e-o-decreto-12-534-25)); há juízes afastando o decreto e excluindo o valor ([TRF3](https://web.trf3.jus.br/noticias-sjsp/Noticiar/ExibirNoticia/1891-bolsa-familia-nao-deve-integrar-calculo-da-renda-familiar)) | Perguntar a renda sem o Bolsa Família e o valor do Bolsa Família em separado. Se só passar do limite por causa dele, marcar reunião (tese judicial) | Bolsa Família entra na renda. B3 vem antes do desfecho de renda e marca a tag `bpc_bolsa_familia` |
| 12 | B1 | “Quantas pessoas moram na casa” pode incluir quem não entra na conta. A família do BPC é requerente, cônjuge, pais (ou padrasto/madrasta), irmãos e filhos solteiros e menores tutelados sob o mesmo teto ([Decreto 6.214, art. 4º](https://www.legjur.com/legislacao/art/dec_00062142007-4)) | Pergunta guiada: “Quem mora com a criança?”, com opções | Pergunta guiada. Padrasto/madrasta só na falta de um dos pais: no máximo 2 nessa posição (Lei 8.742, art. 20, § 1º) |
| 13 | B2 | R$ 405 vale para 2026 (1/4 de R$ 1.621 = R$ 405,25) | Guardar o limite como parâmetro e atualizar todo janeiro | 1/4 exato do salário mínimo, que vem por parâmetro |
| 14 | B4 | Sem laudo, o lead é descartado, mas pode virar cliente depois | Encerrar orientando a buscar a avaliação e agendar retorno em 60 dias | Desqualificado com retorno em 60 dias |
| 15 | A1 | Pedir RG e CPF pelo WhatsApp exige aviso de privacidade (LGPD) | Mensagem de consentimento antes de pedir documentos. Nunca pedir a senha do gov.br; enviar um passo a passo para a própria cliente baixar o CNIS | Resolvido em 09/12: aviso LGPD antes de qualquer dado, versão registrada em `consentimento` |
| A | M5–M7 | A PG compara com a data do nascimento, mas nenhum passo a perguntava | Nova pergunta da data de nascimento | M5a, após M5 = sim |
| B | PG | Demissão no dia do fato gerador ou depois: estava empregada no parto | — | Encaminhar a humano, tag `demissao_apos_fato_gerador`. **Revisto em 02/12:** no ramo filho já nascido, deixa de ir para humano. M7a "Estava de carteira no nascimento?": sim → M7b "Tirou a licença e a empresa pagou?" (sim → desqualificado `licenca_ja_recebida`; não → reunião, tag `licenca_nao_paga`); não → M7c "Data de saída do último emprego de carteira antes do nascimento" → PG com essa data (se for no nascimento ou depois, pergunta de novo). Tag `demissao_apos_fato_gerador` removida |
| — | B2 | Quem não sabe a renda da casa não tinha caminho | — | B2a: perguntar por partes; sem estimativa → humano, tag `renda_desconhecida` |
