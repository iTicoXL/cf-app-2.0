begin;

alter table public.financial_goals
  add column description text check (length(description)<=500),
  add column archived boolean not null default false,
  add column removed boolean not null default false;
-- Registros antigos representam dinheiro já guardado fora do app.
alter table public.goal_contributions
  add column account_id uuid,
  add column withdrawal boolean not null default false,
  add foreign key(user_id,account_id) references public.accounts(user_id,id),
  add check (not withdrawal or account_id is not null);
grant insert(description), update(description,archived,removed) on public.financial_goals to authenticated;
grant insert(account_id,withdrawal), delete on public.goal_contributions to authenticated;

-- Serializar alterações da mesma meta. Conferir também o saldo por dia
-- para que edições retroativas não invalidem um resgate posterior.
create function public.check_goal_transfers() returns trigger
language plpgsql set search_path = '' as $$
declare
  g public.financial_goals%rowtype;
  lowest numeric;
  total numeric;
  linked boolean;
begin
  if tg_table_name='financial_goals' then
    if old.removed then raise exception 'goal_removed' using errcode='23514'; end if;
    g := new;
  else
    if tg_op='INSERT' and new.account_id is null then
      raise exception 'account_required' using errcode='23514';
    end if;
    select * into g from public.financial_goals
      where id=coalesce(new.goal_id,old.goal_id) for update;
    if not found then
      if tg_op='DELETE' then return old; end if;
      raise exception 'goal_missing' using errcode='23503';
    end if;
    if g.archived or g.removed then raise exception 'goal_inactive' using errcode='23514'; end if;
  end if;
  select min(running),sum(delta),bool_or(has_bank) into lowest,total,linked
  from (
    select delta,has_bank,sum(delta) over(order by contributed_on) as running
    from (
      select contributed_on, bool_or(account_id is not null) as has_bank,
        sum(case when withdrawal then -amount_cents else amount_cents end) as delta
      from public.goal_contributions where goal_id=g.id and user_id=g.user_id group by contributed_on
    ) daily
  ) balances;
  if g.initial_cents+coalesce(lowest,0)<0 then
    raise exception 'goal_insufficient' using errcode='23514';
  end if;
  if g.removed and linked and g.initial_cents+total<>0 then
    raise exception 'goal_not_empty' using errcode='23514';
  end if;
  return null;
end $$;
create trigger validate_goal after update on public.financial_goals
  for each row execute function public.check_goal_transfers();
create trigger validate_transfer after insert or update or delete on public.goal_contributions
  for each row execute function public.check_goal_transfers();

create or replace view public.account_balances with (security_invoker=true) as
select a.id,a.name,a.account_type,a.bank_name,a.opening_balance_cents,
  a.opening_balance_cents + coalesce(t.net,0) - coalesce(p.paid,0) + coalesce(r.received,0) - coalesce(g.net,0) as balance_cents,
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
  on (g.user_id,g.account_id)=(a.user_id,a.id);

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
join public.accounts a on (a.user_id,a.id)=(e.user_id,e.account_id);

notify pgrst,'reload schema';
commit;
