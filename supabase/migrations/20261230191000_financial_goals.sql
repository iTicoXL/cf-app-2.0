begin;

create table public.financial_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_cents bigint not null check (target_cents between 1 and 999999999999),
  initial_cents bigint not null default 0 check (initial_cents between 0 and 999999999999),
  deadline date check (deadline between date '1000-01-01' and date '9989-12-31'),
  unique(user_id,id)
);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  goal_id uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  contributed_on date not null check (contributed_on between date '1000-01-01' and current_date),
  foreign key (user_id,goal_id) references public.financial_goals(user_id,id) on delete cascade
);
create index goal_history on public.goal_contributions(user_id,goal_id,contributed_on desc);

alter table public.financial_goals enable row level security;
alter table public.goal_contributions enable row level security;
revoke all on public.financial_goals, public.goal_contributions from public, anon, authenticated;
grant select on public.financial_goals, public.goal_contributions to authenticated;
grant insert(name,target_cents,initial_cents,deadline), update(name,target_cents,initial_cents,deadline)
  on public.financial_goals to authenticated;
grant insert(goal_id,amount_cents,contributed_on), update(amount_cents,contributed_on)
  on public.goal_contributions to authenticated;
create policy own_goals on public.financial_goals for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy own_contributions on public.goal_contributions for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

commit;
