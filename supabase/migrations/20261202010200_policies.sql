-- RLS e policies do core (docs/core/policies-rls.md, seções 5 a 7).
-- Toda tabela de public tem RLS. Sem policy = negado para anon/authenticated.
-- service_role ignora RLS por design (workers, Edge Functions, rotas de integração).

-- 1. Habilitar RLS em todas as tabelas de public.
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end;
$$;

-- 2. Template: 4 policies por conta_id.
do $$
declare
  t text;
begin
  foreach t in array array[
    'empresa',
    'contato',
    'telefone_contato',
    'servico',
    'pipeline',
    'negocio',
    'atividade',
    'nota',
    'anexo',
    'campo_personalizado',
    'valor_campo_personalizado',
    'evento'
  ]
  loop
    execute format(
      'create policy %I on %I for select using (conta_id = auth_conta_id())',
      'select_' || t, t);
    execute format(
      'create policy %I on %I for insert with check (conta_id = auth_conta_id())',
      'insert_' || t, t);
    execute format(
      'create policy %I on %I for update using (conta_id = auth_conta_id()) with check (conta_id = auth_conta_id())',
      'update_' || t, t);
    execute format(
      'create policy %I on %I for delete using (conta_id = auth_conta_id())',
      'delete_' || t, t);
  end loop;
end;
$$;

-- 3. conta: vê a própria; só dono atualiza e apaga. Insert só pelo trigger de signup.
create policy "select_conta" on conta
  for select using (id = auth_conta_id());

create policy "update_conta" on conta
  for update using (id = auth_conta_id() and auth_e_dono())
  with check (id = auth_conta_id());

create policy "delete_conta" on conta
  for delete using (id = auth_conta_id() and auth_e_dono());

-- 4. usuario: vê os da conta; admin altera e remove (menos a si mesmo);
--    cada um altera o próprio perfil. Campos sensíveis: trigger proteger_campos_usuario.
create policy "select_usuario" on usuario
  for select using (conta_id = auth_conta_id());

create policy "update_usuario" on usuario
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_usuario" on usuario
  for delete using (
    conta_id = auth_conta_id()
    and auth_e_admin()
    and id <> auth.uid()
  );

create policy "usuario_atualiza_proprio_perfil" on usuario
  for update using (id = auth.uid())
  with check (id = auth.uid() and conta_id = auth_conta_id());

-- 5. convite: só admin. Aceitação via Edge Function com service_role.
create policy "select_convite" on convite
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_convite" on convite
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "delete_convite" on convite
  for delete using (conta_id = auth_conta_id() and auth_e_admin());

-- 6. etapa: sem conta_id, herda via pipeline.
create policy "select_etapa" on etapa
  for select using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "insert_etapa" on etapa
  for insert with check (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "update_etapa" on etapa
  for update using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  )
  with check (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

create policy "delete_etapa" on etapa
  for delete using (
    exists (
      select 1 from pipeline
      where pipeline.id = etapa.pipeline_id
        and pipeline.conta_id = auth_conta_id()
    )
  );

-- 7. automacao e execucao_automacao: só admin.
create policy "select_automacao" on automacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_automacao" on automacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_automacao" on automacao
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_automacao" on automacao
  for delete using (conta_id = auth_conta_id() and auth_e_admin());

-- Insert/update de execução via worker com service_role.
create policy "select_execucao" on execucao_automacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

-- 8. importacao e exportacao: só admin. Update via worker com service_role.
create policy "select_importacao" on importacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_importacao" on importacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "select_exportacao" on exportacao
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_exportacao" on exportacao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

-- 9. registro_auditoria: só dono lê; qualquer usuário da conta insere; sem update/delete.
create policy "select_auditoria" on registro_auditoria
  for select using (conta_id = auth_conta_id() and auth_e_dono());

create policy "insert_auditoria" on registro_auditoria
  for insert with check (conta_id = auth_conta_id());

-- 10. configuracao_label: todos leem, só admin escreve.
create policy "select_config_label" on configuracao_label
  for select using (conta_id = auth_conta_id());

create policy "insert_config_label" on configuracao_label
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_config_label" on configuracao_label
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "delete_config_label" on configuracao_label
  for delete using (conta_id = auth_conta_id() and auth_e_admin());

-- 11. configuracao_captura: todos leem, só admin atualiza. Insert via trigger de signup.
create policy "select_config_captura" on configuracao_captura
  for select using (conta_id = auth_conta_id());

create policy "update_config_captura" on configuracao_captura
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- 12. integracao_google_agenda: cada um gerencia a sua; admin vê todas.
create policy "select_integracao" on integracao_google_agenda
  for select using (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or auth_e_admin())
  );

create policy "insert_integracao" on integracao_google_agenda
  for insert with check (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  );

create policy "update_integracao" on integracao_google_agenda
  for update using (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  )
  with check (conta_id = auth_conta_id());

create policy "delete_integracao" on integracao_google_agenda
  for delete using (
    conta_id = auth_conta_id()
    and usuario_id = auth.uid()
  );

-- 13. chave_api (ajuste do alinhamento; SQL de docs/modulos): só admin; sem delete (revoga com revogada_em).
create policy "select_chave_api" on chave_api
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "insert_chave_api" on chave_api
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_chave_api" on chave_api
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());
