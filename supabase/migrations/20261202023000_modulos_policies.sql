-- Módulos Atendimento, Assinatura e Plataforma: RLS, policies, triggers e funções.
-- Base: docs/modulos/20261201000000_modulos_atendimento_assinatura.sql, com os ajustes:
--   * chave_api fica de fora (policies já entraram na migration de policies do core);
--   * uso_diario: a conta só lê; escrita só pela integração (service_role) — é base de cobrança;
--   * consentimento: prova LGPD; a conta insere e lê, sem update nem delete
--     (revogação gravada pela integração com service_role);
--   * set_updated_at também em canal_whatsapp e config_ia;
--   * idx_negocio_responsavel e índices dos módulos ficam no schema Drizzle.
-- As rotas de integração rodam com service_role (ignoram RLS): por isso TODA função e
-- rota de integração filtra conta_id explicitamente, a partir da chave de API.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. RLS habilitada em todas as tabelas novas
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'conversa', 'mensagem', 'triagem', 'dado_sensivel', 'consentimento',
    'documento_assinavel', 'envelope', 'envelope_documento', 'evento_assinatura', 'evidencia_final',
    'conta_modulo', 'canal_whatsapp', 'roteiro_versao', 'config_ia', 'uso_diario'
  ]
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Template por conta_id (select, insert, update). Sem DELETE: ninguém apaga pela aplicação.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'conversa', 'mensagem', 'triagem',
    'documento_assinavel', 'envelope', 'envelope_documento'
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
  end loop;
end;
$$;

-- Consentimento LGPD: prova. Conta insere e lê; sem update/delete.
create policy "select_consentimento" on consentimento
  for select using (conta_id = auth_conta_id());

create policy "insert_consentimento" on consentimento
  for insert with check (conta_id = auth_conta_id());

-- Dado sensível: só admin/dono leem; escrita só pela integração (service_role).
create policy "select_dado_sensivel" on dado_sensivel
  for select using (conta_id = auth_conta_id() and auth_e_admin());

-- Evidências: leitura para a conta; escrita só pela rota pública de assinatura (service_role).
create policy "select_evento_assinatura" on evento_assinatura
  for select using (conta_id = auth_conta_id());

create policy "select_evidencia_final" on evidencia_final
  for select using (conta_id = auth_conta_id());

-- Plataforma: configuração da operação só para admin/dono.
create policy "select_canal_whatsapp" on canal_whatsapp
  for select using (conta_id = auth_conta_id());

create policy "update_canal_whatsapp" on canal_whatsapp
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

create policy "select_config_ia" on config_ia
  for select using (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_config_ia" on config_ia
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- Módulos contratados: a conta só lê; quem habilita é a plataforma (service_role).
create policy "select_conta_modulo" on conta_modulo
  for select using (conta_id = auth_conta_id());

-- Uso diário: base de cobrança. A conta só lê; escrita só pela integração (service_role).
create policy "select_uso_diario" on uso_diario
  for select using (conta_id = auth_conta_id());

-- Roteiros: todos leem; só admin/dono criam e editam rascunho.
create policy "select_roteiro_versao" on roteiro_versao
  for select using (conta_id = auth_conta_id());

create policy "insert_roteiro_versao" on roteiro_versao
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());

create policy "update_roteiro_versao" on roteiro_versao
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- ---------------------------------------------------------------------------
-- 3. Roteiro publicado não muda: nova versão = novo registro.
-- ---------------------------------------------------------------------------
create or replace function bloquear_roteiro_publicado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.publicado then
    raise exception 'Roteiro % v% já publicado: crie uma nova versão', old.chave, old.versao
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger trg_roteiro_publicado_imutavel
  before update or delete on roteiro_versao
  for each row execute function bloquear_roteiro_publicado();

-- ---------------------------------------------------------------------------
-- 4. Somente inserção: bloqueia UPDATE/DELETE até para service_role e postgres.
--    Consequência: conta com evidências não é apagada (guarda de 5 anos).
-- ---------------------------------------------------------------------------
create or replace function bloquear_alteracao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Tabela % é somente inserção', tg_table_name
    using errcode = '42501';
end;
$$;

create trigger trg_evento_assinatura_imutavel
  before update or delete on evento_assinatura
  for each row execute function bloquear_alteracao();

create trigger trg_evidencia_final_imutavel
  before update or delete on evidencia_final
  for each row execute function bloquear_alteracao();

-- Documento congelado: só pode ganhar novas versões (novo registro), nunca mudar.
create trigger trg_documento_assinavel_imutavel
  before update or delete on documento_assinavel
  for each row execute function bloquear_alteracao();

-- ---------------------------------------------------------------------------
-- 5. updated_at nas tabelas novas com atualizado_em (função do core)
-- ---------------------------------------------------------------------------
create trigger trg_conversa_updated_at before update on conversa
  for each row execute function set_updated_at();

create trigger trg_triagem_updated_at before update on triagem
  for each row execute function set_updated_at();

create trigger trg_canal_whatsapp_updated_at before update on canal_whatsapp
  for each row execute function set_updated_at();

create trigger trg_config_ia_updated_at before update on config_ia
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Busca exata de contato pelo número do WhatsApp, com e sem o 9º dígito.
--    Entrada: '5596991234567', '+55 (96) 99123-4567', '559691234567' etc.
-- ---------------------------------------------------------------------------
create or replace function buscar_contato_por_numero(p_conta_id uuid, p_numero text)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_digitos text := regexp_replace(coalesce(p_numero, ''), '\D', '', 'g');
  v_ddd text;
  v_resto text;
  v_candidatos text[];
  v_contato uuid;
begin
  if length(v_digitos) >= 12 and left(v_digitos, 2) = '55' then
    v_digitos := substr(v_digitos, 3);
  end if;
  if length(v_digitos) not in (10, 11) then
    return null;
  end if;

  v_ddd := left(v_digitos, 2);
  v_resto := substr(v_digitos, 3);

  if length(v_resto) = 9 and left(v_resto, 1) = '9' then
    v_candidatos := array[v_resto, substr(v_resto, 2)];   -- com e sem o 9
  elsif length(v_resto) = 8 and left(v_resto, 1) in ('6', '7', '8', '9') then
    v_candidatos := array[v_resto, '9' || v_resto];        -- celular antigo sem o 9
  else
    v_candidatos := array[v_resto];                        -- fixo
  end if;

  select t.contato_id into v_contato
  from telefone_contato t
  join contato c on c.id = t.contato_id
  where t.conta_id = p_conta_id
    and t.ddd = v_ddd
    and t.telefone_normalizado = any(v_candidatos)
    and c.deletado_em is null
  order by t.telefone_normalizado = v_resto desc, t.criado_em
  limit 1;

  return v_contato;
end;
$$;

-- Só a integração (service_role) usa esta função.
revoke all on function buscar_contato_por_numero(uuid, text) from public, anon, authenticated;
grant execute on function buscar_contato_por_numero(uuid, text) to service_role;
