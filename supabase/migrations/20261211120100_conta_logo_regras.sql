-- Logo da conta (E10, 11/12). O servidor local não tem o Storage do Supabase, então a logo
-- fica na própria linha da conta como data URL: só PNG, JPEG ou WebP (SVG não, por segurança),
-- já reduzida pelo navegador (até 256 px). Limite de ~300 mil caracteres (~220 KB).
alter table conta add constraint conta_logo_formato check (
  logo is null
  or (
    length(logo) <= 300000
    and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
  )
);

-- Auditoria: a imagem inteira não vai para registro_auditoria; vai um resumo (md5 e tamanho).
create or replace function auditar_conta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_usuario uuid;
  v_ts timestamptz := clock_timestamp();
  v_campo text;
begin
  if old.logo is not null then
    v_old := v_old || jsonb_build_object('logo', 'md5:' || md5(old.logo) || ' (' || length(old.logo) || ' caracteres)');
  end if;
  if new.logo is not null then
    v_new := v_new || jsonb_build_object('logo', 'md5:' || md5(new.logo) || ' (' || length(new.logo) || ' caracteres)');
  end if;
  select id into v_usuario from usuario where id = auth.uid() and conta_id = new.id;
  for v_campo in
    select key from jsonb_each(v_new)
    where key <> 'atualizado_em'
      and v_new->key is distinct from v_old->key
  loop
    insert into registro_auditoria (
      conta_id, usuario_id, entidade, entidade_id, acao, campo, valor_anterior, valor_novo, criado_em
    ) values (
      new.id, v_usuario, 'conta', new.id, 'atualizar', v_campo,
      v_old->>v_campo, v_new->>v_campo, v_ts
    );
  end loop;
  return null;
end;
$$;

revoke all on function auditar_conta() from public, anon, authenticated;
