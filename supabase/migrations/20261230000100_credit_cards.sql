begin;

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  bank_name text not null check (length(trim(bank_name)) between 1 and 100),
  limit_cents bigint not null check (limit_cents between 1 and 9007199254740991),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  unique (user_id, id)
);

create unique index credit_cards_owner_name on public.credit_cards (user_id, lower(trim(name)));
alter table public.credit_cards enable row level security;
revoke all on public.credit_cards from public, anon, authenticated;
grant select, insert on public.credit_cards to authenticated;
create policy own_cards on public.credit_cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy create_own_cards on public.credit_cards for insert to authenticated
  with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
commit;
