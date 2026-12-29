begin;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  opening_balance_cents bigint not null default 0,
  unique (user_id, id),
  unique (user_id, name)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  unique (user_id, id),
  unique (user_id, name)
);

-- O sinal representa o tipo: entrada positiva e saída negativa.
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 200),
  amount_cents bigint not null check (amount_cents <> 0),
  occurred_on date not null,
  payment_method text not null check (payment_method in ('dinheiro','pix','debito','credito','transferencia')),
  notes text,
  responsible text,
  account_id uuid not null,
  category_id uuid not null,
  foreign key (user_id, account_id) references public.accounts(user_id, id),
  foreign key (user_id, category_id) references public.categories(user_id, id)
);

create index transactions_history on public.transactions(user_id, occurred_on desc);
create index transactions_account on public.transactions(user_id, account_id);
create index transactions_category on public.transactions(user_id, category_id);

do $$
declare
  target text;
begin
  foreach target in array array['accounts', 'categories', 'transactions'] loop
    execute format('alter table public.%I enable row level security', target);
    execute format('revoke all on public.%I from public, anon, authenticated', target);
    execute format('grant select, insert, update, delete on public.%I to authenticated', target);
    execute format('create policy owner_only on public.%I for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()))', target);
  end loop;
end $$;

create function public.cf_seed_categories() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.categories (user_id, name)
    select new.id, label from unnest(array['Lazer','Investimento','Conta fixa','Conta variável','Empréstimo']) as label;
  return new;
end;
$$;
revoke all on function public.cf_seed_categories() from public, anon, authenticated;
create trigger cf_user_created after insert on auth.users
  for each row execute function public.cf_seed_categories();

commit;
