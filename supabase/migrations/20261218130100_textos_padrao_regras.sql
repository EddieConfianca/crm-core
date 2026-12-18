-- Textos padrão e modo Autônomo/Manual do Atendimento (18/12). RLS, limites, auditoria.

alter table texto_padrao enable row level security;
alter table preferencia_atendimento enable row level security;

alter table texto_padrao
  add constraint texto_padrao_titulo_tamanho check (char_length(titulo) between 1 and 80),
  add constraint texto_padrao_texto_tamanho check (char_length(texto) between 1 and 4000),
  -- Saudação ao assumir é de uma pessoa, não da equipe toda.
  add constraint texto_padrao_saudacao_pessoal check (not saudacao or usuario_id is not null);

-- Uma saudação por pessoa.
create unique index unico_texto_padrao_saudacao on texto_padrao (usuario_id) where saudacao;

-- Textos: cada um vê os da equipe e os seus; cria, muda e apaga os seus; os da equipe, só admin.
create policy "select_texto_padrao" on texto_padrao
  for select using (
    conta_id = auth_conta_id() and (usuario_id is null or usuario_id = auth.uid())
  );
create policy "insert_texto_padrao" on texto_padrao
  for insert with check (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or (usuario_id is null and auth_e_admin()))
  );
create policy "update_texto_padrao" on texto_padrao
  for update using (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or (usuario_id is null and auth_e_admin()))
  ) with check (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or (usuario_id is null and auth_e_admin()))
  );
create policy "delete_texto_padrao" on texto_padrao
  for delete using (
    conta_id = auth_conta_id()
    and (usuario_id = auth.uid() or (usuario_id is null and auth_e_admin()))
  );

-- Modo: cada um lê e muda o seu.
create policy "select_preferencia_atendimento" on preferencia_atendimento
  for select using (conta_id = auth_conta_id() and usuario_id = auth.uid());
create policy "insert_preferencia_atendimento" on preferencia_atendimento
  for insert with check (conta_id = auth_conta_id() and usuario_id = auth.uid());
create policy "update_preferencia_atendimento" on preferencia_atendimento
  for update using (conta_id = auth_conta_id() and usuario_id = auth.uid())
  with check (conta_id = auth_conta_id() and usuario_id = auth.uid());

create trigger trg_texto_padrao_updated_at
  before update on texto_padrao for each row execute function set_updated_at();
create trigger trg_preferencia_atendimento_updated_at
  before update on preferencia_atendimento for each row execute function set_updated_at();

create trigger trg_texto_padrao_auditoria
  after insert or update or delete on texto_padrao for each row execute function auditar();
create trigger trg_preferencia_atendimento_auditoria
  after insert or update or delete on preferencia_atendimento for each row execute function auditar();
