-- Aba Agenda (E12, 16/12): o app lê os eventos da agenda do Google do próprio usuário logado
-- e cria reuniões nela. A chave de cifra só existe no servidor: sem ela o token não abre.
create or replace function agenda_google_meu_token(p_chave_cifra text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  g integracao_google_agenda%rowtype;
begin
  select * into g from integracao_google_agenda
  where conta_id = auth_conta_id() and usuario_id = auth.uid() and ativo;
  if not found or nullif(p_chave_cifra, '') is null then
    return null;
  end if;
  return jsonb_build_object(
    'integracaoId', g.id,
    'calendarId', coalesce(g.calendar_id, 'primary'),
    'refreshToken', pgp_sym_decrypt(dearmor(g.refresh_token_criptografado), p_chave_cifra)
  );
end;
$$;

revoke all on function agenda_google_meu_token(text) from public, anon;
grant execute on function agenda_google_meu_token(text) to authenticated;
