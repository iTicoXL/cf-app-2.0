begin;

alter table public.accounts
  add column bank_name text,
  add column account_type text not null default 'Outra'
    check (account_type in ('Corrente', 'Poupança', 'Pagamento', 'Investimento', 'Outra'));

-- Não inventar instituição para registros anteriores à Fase 3.
alter table public.accounts add constraint accounts_bank_name_check
  check (bank_name is not null and length(trim(bank_name)) between 1 and 100) not valid;

notify pgrst, 'reload schema';
commit;
