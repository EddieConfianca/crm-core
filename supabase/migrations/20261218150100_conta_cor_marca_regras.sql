-- Kit de Marca (visual grafite + violeta, 18/12): cor principal da conta, usada pelo CRM para
-- montar os tons da interface. Só hexadecimal de 6 dígitos em minúsculas (ex.: #7c3aed);
-- null volta à cor padrão. A auditoria já sai pelo trg_conta_auditoria (campo cor_marca).
alter table conta add constraint conta_cor_marca_formato check (
  cor_marca is null or cor_marca ~ '^#[0-9a-f]{6}$'
);
