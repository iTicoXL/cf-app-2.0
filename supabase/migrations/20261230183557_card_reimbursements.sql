begin;

-- Não deduzir dívidas de nomes informados em compras anteriores.
alter table public.card_purchases
  add column reimbursement_cents bigint not null default 0,
  add check (reimbursement_cents between 0 and total_cents
    and (reimbursement_cents=0 or nullif(trim(responsible),'') is not null)),
  add unique(user_id,id);
grant update(reimbursement_cents) on public.card_purchases to authenticated;

create table public.card_reimbursements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  purchase_id uuid not null,
  account_id uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  received_on date not null,
  expected_received bigint not null,
  purchase_revision bigint not null,
  created_at timestamptz not null default now(),
  foreign key(user_id,purchase_id) references public.card_purchases(user_id,id) on delete restrict,
  foreign key(user_id,account_id) references public.accounts(user_id,id) on delete restrict
);
create index reimbursement_by_purchase on public.card_reimbursements(user_id,purchase_id);
create index reimbursement_by_account on public.card_reimbursements(user_id,account_id);
alter table public.card_reimbursements enable row level security;
revoke all on public.card_reimbursements from public,anon,authenticated;
grant select,delete on public.card_reimbursements to authenticated;
grant insert(purchase_id,account_id,amount_cents,received_on,expected_received,purchase_revision)
  on public.card_reimbursements to authenticated;
create policy own_reimbursements on public.card_reimbursements for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.cf_check_reimbursement() returns trigger language plpgsql set search_path='' as $$
declare purchase public.card_purchases%rowtype; received numeric;
begin
  select * into purchase from public.card_purchases
    where id=new.purchase_id and user_id=auth.uid() for update;
  if not found or purchase.revision<>new.purchase_revision then
    raise exception 'purchase_changed' using errcode='23514';
  end if;
  if new.received_on < purchase.purchased_on or new.received_on > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'invalid_receipt_date' using errcode='23514';
  end if;
  select coalesce(sum(amount_cents),0) into received from public.card_reimbursements
    where user_id=auth.uid() and purchase_id=new.purchase_id;
  if received<>new.expected_received or received+new.amount_cents>purchase.reimbursement_cents then
    raise exception 'reimbursement_changed' using errcode='23514';
  end if;
  return new;
end $$;
create trigger check_reimbursement before insert on public.card_reimbursements
  for each row execute function public.cf_check_reimbursement();

create function public.cf_guard_reimbursed_purchase() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.card_reimbursements
      where user_id=old.user_id and purchase_id=old.id) and
    (new.responsible is distinct from old.responsible or
     new.purchased_on is distinct from old.purchased_on or
     new.reimbursement_cents < (select sum(amount_cents) from public.card_reimbursements
        where user_id=old.user_id and purchase_id=old.id))
  then raise exception 'purchase_has_receipts' using errcode='23514'; end if;
  return new;
end $$;
create trigger guard_reimbursed_purchase before update of responsible,purchased_on,reimbursement_cents
  on public.card_purchases for each row execute function public.cf_guard_reimbursed_purchase();
revoke all on function public.cf_guard_reimbursed_purchase(),public.cf_check_reimbursement() from public,anon,authenticated;

create view public.reimbursement_balances with (security_invoker=true) as
select p.id,p.description,p.purchased_on,p.responsible,p.total_cents,p.reimbursement_cents,
  p.revision,k.name as card_name,coalesce(r.received,0) as received_cents,
  p.reimbursement_cents-coalesce(r.received,0) as pending_cents
from public.card_purchases p
join public.credit_cards k on (k.user_id,k.id)=(p.user_id,p.card_id)
left join (select user_id,purchase_id,sum(amount_cents) as received
  from public.card_reimbursements group by 1,2) r on (r.user_id,r.purchase_id)=(p.user_id,p.id)
where p.reimbursement_cents>0;
revoke all on public.reimbursement_balances from public,anon,authenticated;
grant select on public.reimbursement_balances to authenticated;

create or replace view public.account_balances with (security_invoker=true) as
select a.id,a.name,a.account_type,a.bank_name,a.opening_balance_cents,
  a.opening_balance_cents + coalesce(t.net,0) - coalesce(p.paid,0) + coalesce(r.received,0) as balance_cents,
  coalesce(p.paid,0) as invoice_paid_cents, coalesce(r.received,0) as reimbursed_cents
from public.accounts a
left join (select user_id,account_id,sum(amount_cents) as net from public.transactions
  where occurred_on <= (now() at time zone 'America/Sao_Paulo')::date group by 1,2) t
  on (t.user_id,t.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as paid from public.invoice_payments
  where paid_at<=now() group by 1,2) p on (p.user_id,p.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as received
  from public.card_reimbursements group by 1,2) r
  on (r.user_id,r.account_id)=(a.user_id,a.id);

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
join public.categories c on (c.user_id,c.id)=(p.user_id,p.category_id);

notify pgrst,'reload schema';
commit;
