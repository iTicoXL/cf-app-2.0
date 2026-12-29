begin;
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  due_on date not null,
  paid_on date
);
create index bills_by_month on public.bills(user_id, due_on);
alter table public.bills enable row level security;
revoke all on public.bills from public, anon, authenticated;
grant select, insert, update on public.bills to authenticated;
create policy owner_only on public.bills for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
notify pgrst, 'reload schema';
commit;
