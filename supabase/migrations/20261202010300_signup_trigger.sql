-- Trigger de signup (docs/core/policies-rls.md, seção 4).
-- Novo usuário em auth.users cria conta + usuario (dono) + pipeline padrão com 6 etapas
-- + configuracao_captura.
-- TODO: signup de convidado também cria conta nova; aceitação de convite fica na Edge Function.

-- Remove acentos no slug ("Escritório" -> "escritorio").
create extension if not exists unaccent with schema extensions;

create or replace function on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conta_id uuid;
  v_nome_conta text;
  v_slug_base text;
  v_slug text;
  v_pipeline_id uuid;
  v_etapa_id uuid;
  v_contador int := 0;
begin
  -- Nome da conta vem do metadata do signup; fallback para o email.
  v_nome_conta := coalesce(
    nullif(trim(new.raw_user_meta_data->>'nome_empresa'), ''),
    split_part(new.email, '@', 1)
  );

  -- Slug único a partir do nome. Sufixo numérico sobre a base (x, x-1, x-2...).
  v_slug_base := trim(both '-' from lower(regexp_replace(extensions.unaccent(v_nome_conta), '[^a-zA-Z0-9]+', '-', 'g')));
  if v_slug_base = '' then
    v_slug_base := 'conta';
  end if;

  v_slug := v_slug_base;
  while exists (select 1 from conta where slug = v_slug) loop
    v_contador := v_contador + 1;
    v_slug := v_slug_base || '-' || v_contador;
  end loop;

  insert into conta (nome, slug, plano)
  values (v_nome_conta, v_slug, 'free')
  returning id into v_conta_id;

  insert into usuario (id, conta_id, nome, email, papel)
  values (
    new.id,
    v_conta_id,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'nome'), ''),
      split_part(new.email, '@', 1)
    ),
    new.email,
    'dono'
  );

  insert into pipeline (conta_id, nome, padrao, ordem)
  values (v_conta_id, 'Funil de Vendas', true, 0)
  returning id into v_pipeline_id;

  insert into etapa (pipeline_id, nome, ordem, tipo) values
    (v_pipeline_id, 'Novo', 0, 'aberta'),
    (v_pipeline_id, 'Contato feito', 1, 'aberta'),
    (v_pipeline_id, 'Proposta', 2, 'aberta'),
    (v_pipeline_id, 'Negociação', 3, 'aberta'),
    (v_pipeline_id, 'Ganho', 4, 'ganha'),
    (v_pipeline_id, 'Perdido', 5, 'perdida');

  select id into v_etapa_id
  from etapa
  where pipeline_id = v_pipeline_id
  order by ordem
  limit 1;

  insert into configuracao_captura (conta_id, pipeline_id, etapa_id, ativo)
  values (v_conta_id, v_pipeline_id, v_etapa_id, true);

  return new;
end;
$$;

-- Função de trigger: ninguém chama direto.
revoke all on function on_auth_user_created() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function on_auth_user_created();
