-- Assinatura no modelo LinkLei (E22): modelos editáveis, arquivos cifrados, cadeia de hash dos
-- eventos calculada no banco e as policies do envio pelo escritório.
-- O fluxo do cliente (link público /a/:token) roda no servidor com service_role e acha a conta
-- pelo hash do token, nunca pelo corpo da requisição (regra 4).

alter table modelo_documento enable row level security;
alter table arquivo_assinatura enable row level security;

-- Modelos: a conta lê; só dono e admin criam e editam (Configurações › Assinatura).
create policy "select_modelo_documento" on modelo_documento
  for select using (conta_id = auth_conta_id());
create policy "insert_modelo_documento" on modelo_documento
  for insert with check (conta_id = auth_conta_id() and auth_e_admin());
create policy "update_modelo_documento" on modelo_documento
  for update using (conta_id = auth_conta_id() and auth_e_admin())
  with check (conta_id = auth_conta_id() and auth_e_admin());

create trigger trg_modelo_documento_updated_at
  before update on modelo_documento for each row execute function set_updated_at();
create trigger trg_modelo_documento_auditoria
  after insert or update or delete on modelo_documento for each row execute function auditar();

-- Arquivos: a conta vê os metadados (o conteúdo é cifrado). Gravação e leitura só pelas funções.
-- Sem auditoria por linha: cada arquivo vem junto de um evento_assinatura (prova encadeada), e o
-- conteúdo cifrado não deve ir para registro_auditoria.
create policy "select_arquivo_assinatura" on arquivo_assinatura
  for select using (conta_id = auth_conta_id());

create trigger trg_arquivo_assinatura_imutavel
  before update or delete on arquivo_assinatura
  for each row execute function bloquear_alteracao();

-- Envelope e documento passam a gerar auditoria (regra 8).
create trigger trg_envelope_auditoria
  after insert or update or delete on envelope for each row execute function auditar();
create trigger trg_documento_assinavel_auditoria
  after insert on documento_assinavel for each row execute function auditar();

-- O escritório registra pelo app os eventos que são dele; o resto vem do fluxo do cliente.
create policy "insert_evento_assinatura" on evento_assinatura
  for insert with check (
    conta_id = auth_conta_id()
    and tipo in ('enviado', 'reenviado', 'cancelado', 'escritorio_assinou')
  );

-- Evidência final continua só pelo servidor (service_role), quando a última assinatura acontece.

-- Cadeia de hash: o banco define a hora (relógio do servidor), o hash anterior e o hash do evento.
-- hash = sha256(anterior | tipo | ocorrido_em UTC | ip | user_agent | dados)
create or replace function evento_assinatura_hash(
  p_anterior text,
  p_tipo text,
  p_ocorrido_em timestamptz,
  p_ip text,
  p_user_agent text,
  p_dados jsonb
)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(
    digest(
      coalesce(p_anterior, '') || '|' || p_tipo || '|'
        || to_char(p_ocorrido_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|'
        || coalesce(p_ip, '') || '|' || coalesce(p_user_agent, '') || '|' || p_dados::text,
      'sha256'
    ),
    'hex'
  )
$$;

create or replace function evento_assinatura_encadear()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_conta uuid;
  v_anterior text;
begin
  -- Trava o envelope: eventos do mesmo envelope entram um de cada vez (cadeia sem bifurcação).
  select conta_id into v_conta from envelope where id = new.envelope_id for update;
  if v_conta is null or v_conta <> new.conta_id then
    raise exception 'Envelope não encontrado.' using errcode = 'CRM04';
  end if;
  select hash into v_anterior
  from evento_assinatura
  where envelope_id = new.envelope_id
  order by sequencia desc
  limit 1;
  new.ocorrido_em := clock_timestamp();
  new.dados := coalesce(new.dados, '{}'::jsonb);
  new.hash_anterior := v_anterior;
  new.hash := evento_assinatura_hash(
    v_anterior, new.tipo::text, new.ocorrido_em, new.ip, new.user_agent, new.dados
  );
  return new;
end;
$$;

create trigger trg_evento_assinatura_encadear
  before insert on evento_assinatura
  for each row execute function evento_assinatura_encadear();

-- Confere a cadeia inteira de um envelope (página de verificação e testes).
create or replace function assinatura_cadeia_integra(p_envelope_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  r record;
  v_anterior text := null;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    and not exists (select 1 from envelope where id = p_envelope_id and conta_id = auth_conta_id())
  then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  for r in
    select * from evento_assinatura where envelope_id = p_envelope_id order by sequencia
  loop
    if r.hash_anterior is distinct from v_anterior
      or r.hash <> evento_assinatura_hash(
        r.hash_anterior, r.tipo::text, r.ocorrido_em, r.ip, r.user_agent, r.dados
      )
    then
      return false;
    end if;
    v_anterior := r.hash;
  end loop;
  return true;
end;
$$;

-- Grava um arquivo cifrado. Quem chama: o servidor (service_role, fluxo do cliente) ou um
-- usuário da própria conta (envio pelo escritório).
create or replace function arquivo_assinatura_gravar(
  p_conta_id uuid,
  p_envelope_id uuid,
  p_tipo text,
  p_mime text,
  p_base64 text,
  p_chave_cifra text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_bytes bytea;
  v_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' and p_conta_id is distinct from auth_conta_id() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if nullif(p_chave_cifra, '') is null then
    raise exception 'Chave de cifra ausente (DADOS_SENSIVEIS_CHAVE).' using errcode = 'CRM01';
  end if;
  if p_tipo not in ('original', 'assinado', 'selfie', 'desenho', 'govbr') then
    raise exception 'Tipo de arquivo inválido.' using errcode = 'CRM03', detail = 'tipo';
  end if;
  -- Pelo app, o escritório só grava o documento original; o resto é prova do fluxo do cliente.
  if coalesce(auth.role(), '') <> 'service_role' and p_tipo <> 'original' then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  v_bytes := decode(coalesce(p_base64, ''), 'base64');
  if length(v_bytes) = 0 or length(v_bytes) > 10 * 1024 * 1024 then
    raise exception 'Arquivo vazio ou maior que 10 MB.' using errcode = 'CRM03', detail = 'arquivo';
  end if;
  if p_envelope_id is not null
    and not exists (select 1 from envelope where id = p_envelope_id and conta_id = p_conta_id)
  then
    raise exception 'Envelope não encontrado.' using errcode = 'CRM04';
  end if;
  insert into arquivo_assinatura (conta_id, envelope_id, tipo, mime, sha256, tamanho, conteudo_cifrado)
  values (
    p_conta_id, p_envelope_id, p_tipo, p_mime,
    encode(digest(v_bytes, 'sha256'), 'hex'),
    length(v_bytes),
    armor(pgp_sym_encrypt_bytea(v_bytes, p_chave_cifra))
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function arquivo_assinatura_ler(p_id uuid, p_chave_cifra text)
returns table (tipo text, mime text, sha256 text, base64 text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v arquivo_assinatura;
begin
  select * into v from arquivo_assinatura a where a.id = p_id;
  if v.id is null
    or (coalesce(auth.role(), '') <> 'service_role' and v.conta_id is distinct from auth_conta_id())
  then
    raise exception 'Arquivo não encontrado.' using errcode = 'CRM04';
  end if;
  return query select
    v.tipo, v.mime, v.sha256,
    encode(pgp_sym_decrypt_bytea(dearmor(v.conteudo_cifrado), p_chave_cifra), 'base64');
end;
$$;

-- CPF do contato (dado_sensivel) para preencher o documento. Mesma regra de quem pode chamar.
create or replace function assinatura_cpf_contato(p_contato_id uuid, p_chave_cifra text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_conta uuid;
  v_cifrado text;
begin
  select conta_id into v_conta from contato where id = p_contato_id;
  if v_conta is null
    or (coalesce(auth.role(), '') <> 'service_role' and v_conta is distinct from auth_conta_id())
  then
    return null;
  end if;
  select valor_cifrado into v_cifrado
  from dado_sensivel
  where contato_id = p_contato_id and conta_id = v_conta and tipo = 'cpf'
  order by criado_em desc
  limit 1;
  if v_cifrado is null or nullif(p_chave_cifra, '') is null then
    return null;
  end if;
  return pgp_sym_decrypt(dearmor(v_cifrado), p_chave_cifra);
end;
$$;

revoke all on function evento_assinatura_encadear() from public, anon, authenticated;
revoke all on function assinatura_cadeia_integra(uuid) from public, anon;
grant execute on function assinatura_cadeia_integra(uuid) to authenticated, service_role;
revoke all on function arquivo_assinatura_gravar(uuid, uuid, text, text, text, text) from public, anon;
grant execute on function arquivo_assinatura_gravar(uuid, uuid, text, text, text, text) to authenticated, service_role;
revoke all on function arquivo_assinatura_ler(uuid, text) from public, anon;
grant execute on function arquivo_assinatura_ler(uuid, text) to authenticated, service_role;
revoke all on function assinatura_cpf_contato(uuid, text) from public, anon;
grant execute on function assinatura_cpf_contato(uuid, text) to authenticated, service_role;
