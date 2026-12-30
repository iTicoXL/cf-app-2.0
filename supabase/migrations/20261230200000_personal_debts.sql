begin;

create table public.personal_debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  receivable boolean not null,
  person text not null check (char_length(btrim(person)) between 1 and 80),
  description text not null default '' check (char_length(description)<=80),
  total_cents bigint not null check (total_cents between 1 and 999999999999),
  prior_cents bigint not null default 0 check (prior_cents between 0 and total_cents),
  due_on date check (due_on between date '1000-01-01' and date '9989-12-31'),
  opening_account uuid,
  opened_on date,
  unique(user_id,id),
  foreign key (user_id,opening_account) references public.accounts(user_id,id),
  check ((opening_account is null) = (opened_on is null)),
  check (opened_on is null or (prior_cents=0 and opened_on between date '1000-01-01' and current_date and (due_on is null or due_on>=opened_on)))
);

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  debt_id uuid not null,
  account_id uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  paid_on date not null check (paid_on between date '1000-01-01' and current_date),
  foreign key (user_id,debt_id) references public.personal_debts(user_id,id) deferrable initially deferred,
  foreign key (user_id,account_id) references public.accounts(user_id,id)
);
create index debt_history on public.debt_payments(user_id,debt_id,paid_on desc);

alter table public.personal_debts enable row level security;
alter table public.debt_payments enable row level security;
revoke all on public.personal_debts,public.debt_payments from public,anon,authenticated;
grant select, delete on public.personal_debts,public.debt_payments to authenticated;
grant insert(receivable,person,description,total_cents,prior_cents,due_on,opening_account,opened_on),
  update(person,description,total_cents,prior_cents,due_on) on public.personal_debts to authenticated;
grant insert(debt_id,account_id,amount_cents,paid_on) on public.debt_payments to authenticated;
create policy own_debts on public.personal_debts for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy own_debt_payments on public.debt_payments for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Serializa as baixas da mesma dívida, inclusive em duas abas.
create function public.validate_debt_balance() returns trigger
language plpgsql set search_path='' as $$
declare
  d public.personal_debts%rowtype;
  paid numeric;
begin
  if tg_table_name='personal_debts' then
    d:=new;
    if old.opening_account is not null and new.total_cents<>old.total_cents then
      raise exception 'opening_locked' using errcode='23514';
    end if;
  else
    select * into d from public.personal_debts where id=new.debt_id and user_id=new.user_id for update;
    if not found then raise exception 'missing_debt' using errcode='23503'; end if;
    if new.paid_on<d.opened_on then raise exception 'before_opening' using errcode='23514'; end if;
  end if;
  select coalesce(sum(amount_cents),0) into paid from public.debt_payments
    where user_id=d.user_id and debt_id=d.id;
  if paid+d.prior_cents>d.total_cents then raise exception 'overpaid' using errcode='23514'; end if;
  return null;
end $$;
create trigger check_debt after update on public.personal_debts
  for each row execute function public.validate_debt_balance();
create trigger check_payment after insert on public.debt_payments
  for each row execute function public.validate_debt_balance();

-- O empréstimo inicial só movimenta a conta quando solicitado.
create view public.debt_cashflows with (security_invoker=true) as
select 'debt-open-'||d.id::text as id,d.user_id,d.opening_account as account_id,d.opened_on as occurred_on,
  case when d.receivable then -d.total_cents else d.total_cents end as amount_cents,
  (case when d.receivable then 'Emprestei · ' else 'Empréstimo recebido · ' end)||d.person as description,d.description as notes
from public.personal_debts d where d.opening_account is not null
union all
select 'debt-pay-'||p.id::text,p.user_id,p.account_id,p.paid_on,
  case when d.receivable then p.amount_cents else -p.amount_cents end,
  (case when d.receivable then 'Recebimento · ' else 'Pagamento · ' end)||d.person,d.description
from public.debt_payments p join public.personal_debts d on (d.user_id,d.id)=(p.user_id,p.debt_id);
revoke all on public.debt_cashflows from public,anon,authenticated;
grant select on public.debt_cashflows to authenticated;

create or replace view public.account_balances with (security_invoker=true) as
select a.id,a.name,a.account_type,a.bank_name,a.opening_balance_cents,
  a.opening_balance_cents + coalesce(t.net,0) - coalesce(p.paid,0) + coalesce(r.received,0) - coalesce(g.net,0) + coalesce(d.net,0) as balance_cents,
  coalesce(p.paid,0) as invoice_paid_cents, coalesce(r.received,0) as reimbursed_cents
from public.accounts a
left join (select user_id,account_id,sum(amount_cents) as net from public.transactions
  where occurred_on <= (now() at time zone 'America/Sao_Paulo')::date group by 1,2) t
  on (t.user_id,t.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as paid from public.invoice_payments
  where paid_at<=now() group by 1,2) p on (p.user_id,p.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as received
  from public.card_reimbursements group by 1,2) r
  on (r.user_id,r.account_id)=(a.user_id,a.id)
left join (select user_id, account_id, sum(case when withdrawal then -amount_cents else amount_cents end) as net
  from public.goal_contributions where account_id is not null group by 1,2) g
  on (g.user_id,g.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as net
  from public.debt_cashflows group by 1,2) d
  on (d.user_id,d.account_id)=(a.user_id,a.id);

create or replace view public.movement_history with (security_invoker=true) as
select t.id::text as id, t.description, t.occurred_on, t.amount_cents,
       t.category_id, t.account_id, t.payment_method, t.notes, t.responsible,
       jsonb_build_object('name',a.name) as accounts,
       case when c.id is not null then jsonb_build_object('name',c.name) end as categories,
       null::text as card_name, null::integer as installments, 0::bigint as reimbursement_cents
from public.transactions t
join public.accounts a on (a.user_id,a.id)=(t.user_id,t.account_id)
left join public.categories c on (c.user_id,c.id)=(t.user_id,t.category_id)
union all
select 'card-' || p.id::text, p.description, p.purchased_on, -p.total_cents,
       p.category_id, null::uuid, 'credito', p.notes, p.responsible,
       null::jsonb, jsonb_build_object('name',c.name), k.name, p.installments, p.reimbursement_cents
from public.card_purchases p
join public.credit_cards k on (k.user_id,k.id)=(p.user_id,p.card_id)
join public.categories c on (c.user_id,c.id)=(p.user_id,p.category_id)
union all
select 'goal-' || e.id::text, (case when e.withdrawal then 'Resgate · ' else 'Aporte · ' end) || g.name,
  e.contributed_on, case when e.withdrawal then e.amount_cents else -e.amount_cents end,
  null::uuid, e.account_id, 'transferencia', null::text, null::text,
  jsonb_build_object('name',a.name),null::jsonb,null::text,null::integer,0::bigint
from public.goal_contributions e
join public.financial_goals g on (g.user_id,g.id)=(e.user_id,e.goal_id)
join public.accounts a on (a.user_id,a.id)=(e.user_id,e.account_id)
union all
select f.id,f.description,f.occurred_on,f.amount_cents,null::uuid,f.account_id,'transferencia',
  f.notes,null::text,jsonb_build_object('name',a.name),null::jsonb,null::text,null::integer,0::bigint
from public.debt_cashflows f join public.accounts a on (a.user_id,a.id)=(f.user_id,f.account_id);

notify pgrst,'reload schema';
commit;
