# CRM Core - Feature List

# **Feature List — CRM Core (v0.7)**

> **Estado em 13/12/2026 (CRM Jurídico, PRs até #34).** Feito: login, recuperação e troca de
> senha (seção 1); contatos com telefones normalizados e origem do lead (2); serviços (4); negócios
> no funil, chamado "Jornada" na tela, com mover, ganhar e perder (5); atividades/tarefas (6);
> notas (7); auditoria gravada por trigger (13); Configurações com conta, logo do escritório,
> equipe, serviços e funis (15); Início (17). WhatsApp (14) foi além do MVP 1: bot de triagem
> Deyzi pela Evolution API, tela de Conversas e assumir conversa. Pendente: empresas (3), anexos
> (7), campos personalizados (8), personalização de rótulos (9), importação (10), exportação
> (11), automações (12), link de captura (16), Google Agenda (18), ERP e e-mail (19). Novos
> itens fora desta lista: processos, intimações (DJEN/DataJud) e requerimentos INSS na F3;
> WhatsApp oficial via Tech Provider com guardrails (ver `tese-de-produto.md`, "Modelo de
> entrega").


## **1. Auth & Conta (multi-tenant)**

**Cadastro**

- Criar conta com nome, email, senha, nome da empresa.
- Validar email único.
- Senha mínima de 8 caracteres.
- Criar `Conta` + `Usuario` com papel `dono`.
- Trigger cria pipeline padrão com 6 etapas.

**Login**

- Login com email + senha.
- Sessão em cookie httpOnly.
- Logout.
- Recuperação de senha por email.

**Membros**

- Convidar por email com papel.
- Aceitar convite via link com token.
- Listar membros.
- Remover membro.
- Alterar papel.
- Transferir propriedade (só dono).

**Conta**

- Editar nome, slug, plano.
- Apagar conta (soft + hard delete agendado).
- Exportar todos os dados.

**Permissões**

- Dono: tudo.
- Admin: tudo exceto apagar conta, mudar plano, transferir propriedade.
- Membro: criar e editar contatos, negócios, atividades. Não importa, não exporta, não convida.

---

## **2. Contatos**

- Criar, editar, excluir (soft delete).
- Listar com paginação.
- Buscar por nome, telefone, email, empresa.
- Filtrar por origem.
- Ordenar por nome, criado_em, última atividade.
- Ver detalhe.
- Timeline de atividades.
- Múltiplos telefones com principal.
- Email, empresa, cargo, observações.
- Campos personalizados.
- Botão “Chamar no WhatsApp”.
- Registro rápido pós-conversa.
- Exibir chips de serviços vinculados.
- Botão “+ adicionar serviço”.
- Exibir origem.
- Exibir auditoria.

---

## **3. Empresas**

- Criar, editar, excluir.
- Listar, buscar por nome.
- Ver detalhe.
- Listar contatos vinculados.
- Listar negócios vinculados.
- **Cidade (texto livre).**
- **Estado (UF, dropdown com UFs brasileiras).**
- **Filtrar por cidade e estado.**
- Campos personalizados.
- Auditoria.

---

## **4. Serviços (novo)**

- Criar serviço com nome e cor.
- Editar serviço.
- Desativar serviço.
- Reordenar serviços.
- Listar serviços.
- Usar serviço ao criar negócio.
- Filtrar negócios por serviço.
- Renomear “Serviço” com lápis.

---

## **5. Negócios & Pipeline**

**Pipeline**

- Pipeline padrão no onboarding (6 etapas).
- Criar pipeline adicional.
- Renomear pipeline com lápis.
- Arquivar pipeline.
- Definir pipeline padrão.

**Etapas**

- Criar etapa (**limite de 9 por pipeline**).
- Renomear etapa com lápis.
- Reordenar (drag).
- Tipo: aberta, ganha, perdida.
- Excluir etapa (sem negócio vinculado).
- Mensagem clara ao atingir limite de 9.

**Negócios**

- Criar negócio: contato + serviço + etapa + valor.
- **Sem campo de título.**
- Editar inline.
- Excluir.
- Arrastar entre etapas.
- Valor e moeda.
- Data prevista.
- Vincular empresa.
- Marcar ganho ou perdido.
- Observações.
- Campos personalizados.
- Timeline e auditoria.

**Kanban**

- Colunas por etapa.
- Drag and drop.
- Card: nome do contato + chip do serviço + valor + data.
- Colapsar/expandir coluna.
- Scroll horizontal no mobile.

**Lista**

- Alternar entre kanban e lista.
- Filtrar por etapa, responsável, serviço, valor.

---

## **6. Atividades & Tarefas**

- Criar atividade (tarefa, lembrete, ligação, whatsapp, email, reunião, outro).
- Editar, excluir.
- Marcar como concluída.
- Data de vencimento.
- Vincular a contato e/ou negócio.
- Resultado (respondeu, agendou, pediu preço, sem interesse, outro).
- Listar.
- Filtrar por: hoje, atrasadas, próximas, concluídas.
- **Exibir criado_em (data de criação).**
- **Exibir criado_por (autor).**
- **Exibir concluida_em (data de conclusão).**
- Ver no detalhe do contato e do negócio.
- Ver no Início.

**Registro rápido pós-conversa**

- Tela mobile-first.
- Botões de resultado.
- Campos: resumo, próxima ação, data de retorno.

---

## **7. Notas & Anexos**

**Notas**

- Criar, editar, excluir.
- Vincular a contato ou negócio.
- Aparecem na timeline.

**Anexos**

- Upload (limite 10 MB).
- Tipos: imagem, PDF, doc, planilha.
- Vincular a contato, negócio ou atividade.
- Download, excluir.
- Ver na timeline.

---

## **8. Campos Personalizados**

- Criar para: contato, empresa, negócio.
- Tipos: texto, número, data, booleano, seleção.
- Label, opções, obrigatório, ordem.
- Desativar sem apagar valores.
- Excluir com confirmação.
- Preencher valor no cadastro.
- Ver no detalhe.
- Usar em filtros e automações.

---

## **9. Personalização (lápis)**

- Renomear labels de entidades: Contato, Empresa, Negócio, Pipeline, Etapa, Atividade, Nota, Anexo, Serviço.
- Renomear labels de campos do sistema.
- Restaurar label padrão.
- Renomear pipeline, etapas e serviços.
- Renomear campos personalizados.

**UX:** lápis ao lado do label, edição inline, Enter salva, Esc cancela, placeholder com padrão, botão “restaurar padrão”, sem confirmação.

---

## **10. Importação**

- Upload `.csv`, `.xlsx`, `.xls`.
- Detecção de encoding, delimitador, cabeçalho.
- Prévia das 5 primeiras linhas.
- Mapeamento automático.
- Dropdown por coluna: campo, ignorar, criar campo, mover para observações.
- Política de duplicados: atualizar, ignorar, criar novo.
- Importação assíncrona com progresso.
- Relatório final.
- Download de erros.
- Histórico.
- Auditoria.
- Normalização de telefone.
- **Reconhecer cidade e estado.**
- Acesso: dono e admin.

---

## **11. Exportação**

- Exportar contatos, empresas, negócios, atividades, tudo.
- CSV e JSON.
- Auditoria.
- Exportação assíncrona.
- Download.
- Histórico.
- Disponível em todos os planos.
- Dono e admin.

---

## **12. Automações**

**Automação**

- Criar, editar, ativar/desativar, excluir, duplicar.
- Listar.

**Gatilhos**

- Contato criado.
- Negócio criado.
- Negócio movido de etapa.
- Negócio ganho.
- Negócio perdido.
- Atividade concluída.

**Condições**

- Campo + operador + valor.
- Operadores: igual, diferente, maior, menor, contém, vazio, preenchido.
- Combinador: E.

**Ações**

- Criar tarefa.
- Criar nota.
- Mover etapa.
- Atribuir usuário.
- Webhook.

**Execução**

- Motor em TypeScript.
- Fila [Trigger.dev](https://trigger.dev/).
- Retry, idempotência, log.
- Teto: free 3 ativas, pro ilimitado.

**UI**

- Tela com lista.
- Criação em 3 passos.
- Preview em linguagem natural.

**Acesso:** dono e admin.

---

## **13. Auditoria**

- Registrar criar, atualizar, remover de toda entidade.
- Quem, quando, o quê, valor anterior, valor novo.
- Personalização de labels.
- Importações, exportações, execuções de automação.
- Listar por entidade.
- Filtrar.
- Exportar.
- Dono.

---

## **14. WhatsApp (MVP 1)**

- Botão `wa.me`.
- Mensagem pré-preenchida.
- Registrar atividade.
- Registro rápido pós-conversa.
- Cadastro rápido via link público `/c/{slug}`.
- Link mobile-first.
- Confirmação simples.
- Rate limit, honeypot, log.
- Configuração: slug, ativo, pipeline, etapa, mensagem.

---

## **15. Configurações**

**Conta:** nome, slug, plano, fuso, apagar conta.

**Membros:** listar, convidar, remover, alterar papel.

**Dados:** importar, exportar.

**Personalização:** restaurar labels.

**Segurança:** alterar senha, sessões ativas.

**Link de Captura:** slug, ativo, pipeline, etapa, mensagem, campos.

**Integrações (pós-MVP):** Google Agenda, ERP, email.

---

## **16. Link de Captura**

- Rota pública `/c/{slug}`.
- Formulário mobile-first.
- Campos: Nome, WhatsApp, Empresa, Interesse, Observação.
- Cria Contato com origem `link`.
- Opcionalmente cria Negócio.
- Registra Atividade.
- Confirmação simples.
- Rate limit, honeypot, log.
- Configuração: pipeline, etapa, mensagem, campos visíveis.

**Acesso à config:** dono e admin.

---

## **17. Início (dashboard)**

- Saudação.
- Três números: Contatos, Negócios abertos, Tarefas de hoje.
- Lista de tarefas de hoje com checkbox.
- Lista de últimos contatos.
- Botão “Novo contato”.

**Sem gráficos no MVP.**

---

## **18. Google Agenda (pós-MVP)**

**Fase 1 — unidirecional**

- Conectar Google Agenda via OAuth 2.0.
- Armazenar refresh token criptografado.
- Criar evento ao criar `Atividade` tipo `reuniao`.
- Desconectar.

**Fase 2 — bidirecional**

- Push notifications.
- Sincronizar alterações do Google para o CRM.

**Fase 3 — Outlook**

- Microsoft Graph.

---

## **19. ERP e Email (pós-MVP)**

- Adapters por provedor.
- ERP: TOTVS, Omie, Bling, Conta Azul.
- Email: Gmail, Outlook, Resend, SendGrid.
- API REST + endpoints.

---

# **Definition of Done**

1. Funciona no desktop e mobile.
2. Passa em testes (unitário + integração).
3. RLS aplicada (se toca banco).
4. Gera auditoria (se altera dado).
5. Estado vazio, loading e erro tratados.
6. Revisada por outro dev.
7. Documentada (se API pública).
8. Não quebra testes existentes.

---

# **Roadmap técnico**

| **Semana** | **Foco** |
| --- | --- |
| 1–2 | Fundação: monorepo, Supabase, Drizzle, RLS, Auth, multi-tenancy |
| 3–4 | Core: contatos, empresas (cidade/estado), pipeline, negócios, serviços |
| 5 | Atividades, notas, anexos, Início |
| 6 | Campos personalizados, lápis, auditoria |
| 7 | Importação, exportação |
| 8 | WhatsApp MVP 1: `wa.me`, registro rápido, link de captura |
| 9–10 | Automações: motor, fila, UI |
| 11–12 | Polimento, animações, testes, deploy |
| 13+ | Google Agenda, ERP, email |