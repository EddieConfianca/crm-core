-- Módulos Atendimento e Assinatura + ajustes do core
-- Aplicar depois das migrations do Drizzle (schema) e das funções do core (auth_conta_id etc.).
-- As rotas de integração rodam com service_role (ignoram RLS): por isso TODA função e
-- rota de integração filtra conta_id explicitamente, a partir da chave de API.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. RLS padrão (template do core) nas tabelas novas
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'conversa','mensagem','triagem','consentimento',
    'documento_assinavel','envelope','envelope_documento',
    'uso_diario'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "select_%1$s" on %1$I for select using (conta_id = auth_conta_id())', t);
    execute format('create policy "insert_%1$s" on %1$I for insert with check (conta_id = auth_conta_id())', t);
    execute format('create policy "update_%1$s" on %1$I for update using (conta_id = auth_conta_id()) with check (conta_id = auth_conta_id())', t);
  end loop;
end $$;
-- Sem policy de DELETE nessas tabelas: ninguém apaga pela aplicação.

-- Dado sensível: só admin/dono leem; escrita só pela integração (service_role).
alter table dado_sensivel enable row level security;
create policy "select_dado_sensivel" on dado_sensivel
  for select using (conta_id = auth_conta_id() and auth_e_admin());

-- Chave de API: só admin/dono veem e gerenciam.
alter table chave_api enable row level security;
create policy "select_chave_api" on chave_api for select using (conta_id = auth_conta_id() and auth_e_admin());
create policy "insert_chave_api" on chave_api for insert with check (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_chave_api" on chave_api for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- Evidências: leitura para a conta; escrita só pela rota pública de assinatura (service_role).
alter table evento_assinatura enable row level security;
create policy "select_evento_assinatura" on evento_assinatura for select using (conta_id = auth_conta_id());
alter table evidencia_final enable row level security;
create policy "select_evidencia_final" on evidencia_final for select using (conta_id = auth_conta_id());

-- Plataforma: configuração da operação só para admin/dono.
alter table canal_whatsapp enable row level security;
create policy "select_canal_whatsapp" on canal_whatsapp for select using (conta_id = auth_conta_id());
create policy "update_canal_whatsapp" on canal_whatsapp for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

alter table config_ia enable row level security;
create policy "select_config_ia" on config_ia for select using (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_config_ia" on config_ia for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- Módulos contratados: a conta só lê; quem habilita é a plataforma (service_role).
alter table conta_modulo enable row level security;
create policy "select_conta_modulo" on conta_modulo for select using (conta_id = auth_conta_id());

-- Roteiros: todos leem; só admin/dono criam e editam rascunho.
alter table roteiro_versao enable row level security;
create policy "select_roteiro_versao" on roteiro_versao for select using (conta_id = auth_conta_id());
create policy "insert_roteiro_versao" on roteiro_versao for insert with check (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_roteiro_versao" on roteiro_versao for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id());

-- Roteiro publicado não muda: nova versão = novo registro.
create or replace function bloquear_roteiro_publicado()
returns trigger language plpgsql as $$
begin
  if old.publicado then
    raise exception 'Roteiro % v% já publicado: crie uma nova versão', old.chave, old.versao;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create trigger trg_roteiro_publicado_imutavel
  before update or delete on roteiro_versao
  for each row execute function bloquear_roteiro_publicado();

-- ---------------------------------------------------------------------------
-- 2. Imutabilidade: bloqueia UPDATE/DELETE até para service_role
-- ---------------------------------------------------------------------------
create or replace function bloquear_alteracao()
returns trigger language plpgsql as $$
begin
  raise exception 'Tabela % é somente inserção', tg_table_name;
end $$;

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

-- evidencia_final.enviado_cliente_em precisa ser gravado no INSERT (enviar antes de registrar)
-- ou numa tabela de log à parte; não há UPDATE.

-- ---------------------------------------------------------------------------
-- 3. updated_at nas tabelas novas (função do core)
-- ---------------------------------------------------------------------------
create trigger trg_conversa_updated_at before update on conversa
  for each row execute function set_updated_at();
create trigger trg_triagem_updated_at before update on triagem
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Busca exata de contato pelo número do WhatsApp, com e sem o 9º dígito
--    Entrada: '5596991234567', '+55 (96) 99123-4567', '559691234567' etc.
-- ---------------------------------------------------------------------------
create or replace function buscar_contato_por_numero(p_conta_id uuid, p_numero text)
returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_digitos text := regexp_replace(p_numero, '\D', '', 'g');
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
    v_candidatos := array[v_resto, substr(v_resto, 2)];       -- com e sem o 9
  elsif length(v_resto) = 8 and left(v_resto, 1) in ('6','7','8','9') then
    v_candidatos := array[v_resto, '9' || v_resto];            -- celular antigo sem o 9
  else
    v_candidatos := array[v_resto];                            -- fixo
  end if;

  select t.contato_id into v_contato
  from telefone_contato t
  join contato c on c.id = t.contato_id
  where t.conta_id = p_conta_id
    and t.ddd = v_ddd
    and t.telefone_normalizado = any(v_candidatos)
    and c.deletado_em is null
  limit 1;

  return v_contato;
end $$;

-- Só a integração usa esta função.
revoke all on function buscar_contato_por_numero(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Índices
-- ---------------------------------------------------------------------------
create index if not exists idx_triagem_conta_desfecho on triagem (conta_id, desfecho);
create index if not exists idx_conversa_conta_status on conversa (conta_id, status);
create index if not exists idx_envelope_conta_status on envelope (conta_id, status);
create index if not exists idx_negocio_responsavel on negocio (conta_id, responsavel_id);
