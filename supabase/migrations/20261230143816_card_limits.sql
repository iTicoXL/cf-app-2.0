-- Somente pagamentos efetivados. A futura rotina de pagamento fará a baixa
-- bancária e a inserção na mesma transação. Sem escrita direta pelo app.
create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null,
  closes_on date not null,
  due_on date not null check (due_on >= closes_on),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  paid_at timestamptz not null default now(),
  foreign key (user_id,card_id) references public.credit_cards(user_id,id) on delete restrict
);
create index invoice_payments_cycle on public.invoice_payments(user_id,card_id,closes_on,due_on);
alter table public.invoice_payments enable row level security;
revoke all on public.invoice_payments from public, anon, authenticated;
grant select on public.invoice_payments to authenticated;
create policy read_own_invoice_payments on public.invoice_payments for select to authenticated
  using (user_id = (select auth.uid()));

-- Somar separadamente evita multiplicar pagamentos por número de parcelas.
create view public.card_invoice_balances with (security_invoker=true) as
with charges as (
  select user_id,card_id,closes_on,due_on,sum(amount_cents) as billed_cents
  from public.card_installments group by 1,2,3,4
), payments as (
  select user_id,card_id,closes_on,due_on,sum(amount_cents) as paid_cents
  from public.invoice_payments where paid_at <= now() group by 1,2,3,4
)
select user_id,card_id,closes_on,due_on,billed_cents,coalesce(paid_cents,0) as paid_cents,
  greatest(0,billed_cents-coalesce(paid_cents,0)) as outstanding_cents
from charges left join payments using(user_id,card_id,closes_on,due_on);

create view public.card_limits with (security_invoker=true) as
with calendar as (
  select (now() at time zone 'America/Sao_Paulo')::date as today
), cycles as (
  select k.*,today, (date_trunc('month',today::timestamp) +
    case when extract(day from today)>=k.closing_day or today+1=(date_trunc('month',today::timestamp)+interval '1 month')::date
      then interval '1 month' else interval '0' end)::date as cycle_month
  from public.credit_cards k cross join calendar
), dates as (
  select *,least(cycle_month+(closing_day-1),(cycle_month+interval '1 month')::date-1) as current_close,
    least((cycle_month+interval '1 month')::date+(closing_day-1),(cycle_month+interval '2 months')::date-1) as next_close
  from cycles
)
select d.id,d.name,d.bank_name,d.limit_cents,d.closing_day,d.due_day,d.archived,
  d.current_close,d.next_close,b.used_cents,d.limit_cents-b.used_cents as available_cents,
  b.current_cents,b.next_cents,b.closed_cents
from dates d cross join lateral (
  select coalesce(sum(outstanding_cents),0) as used_cents,
    coalesce(sum(outstanding_cents) filter(where closes_on=d.current_close),0) as current_cents,
    coalesce(sum(outstanding_cents) filter(where closes_on=d.next_close),0) as next_cents,
    coalesce(sum(outstanding_cents) filter(where closes_on<=d.today),0) as closed_cents
  from public.card_invoice_balances i where i.user_id=d.user_id and i.card_id=d.id
) b;
revoke all on public.card_invoice_balances,public.card_limits from public,anon,authenticated;
grant select on public.card_invoice_balances,public.card_limits to authenticated;
notify pgrst,'reload schema';
