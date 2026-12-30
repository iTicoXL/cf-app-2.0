begin;

alter table public.credit_cards add column archived boolean not null default false;

grant update (name, bank_name, limit_cents, closing_day, due_day, archived)
  on public.credit_cards to authenticated;
grant delete on public.credit_cards to authenticated;

create policy update_own_cards on public.credit_cards for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy delete_own_cards on public.credit_cards for delete to authenticated
  using (user_id = (select auth.uid()));

-- Compras e faturas devem referenciar (user_id, id) com ON DELETE RESTRICT.
notify pgrst, 'reload schema';
commit;
