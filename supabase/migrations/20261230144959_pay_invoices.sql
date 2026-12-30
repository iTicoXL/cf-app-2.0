-- Cada pagamento é a própria baixa bancária. Não gera outra despesa.
alter table public.invoice_payments
  add column account_id uuid not null,
  add column paid_on date not null,
  add column expected_cents bigint not null,
  add foreign key (user_id,account_id) references public.accounts(user_id,id) on delete restrict;
create index invoice_payment_account on public.invoice_payments(user_id,account_id);
grant insert(card_id,closes_on,due_on,account_id,paid_on,amount_cents,expected_cents)
  on public.invoice_payments to authenticated;
create policy pay_own_invoice on public.invoice_payments for insert to authenticated
  with check (user_id=(select auth.uid()));

-- Serializar alterações de compras e pagamentos do mesmo usuário.
create function public.cf_validate_payment() returns trigger language plpgsql set search_path='' as $$
declare pending numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 41));
  if new.paid_on > (now() at time zone 'America/Sao_Paulo')::date or new.paid_on < date '1000-01-01' then
    raise exception 'invalid_payment_date' using errcode='23514';
  end if;
  select outstanding_cents into pending from public.card_invoice_balances
    where user_id=auth.uid() and card_id=new.card_id and closes_on=new.closes_on and due_on=new.due_on;
  if pending is null or pending<>new.expected_cents or new.amount_cents>pending or new.amount_cents<=0 then
    raise exception 'invoice_changed' using errcode='23514';
  end if;
  return new;
end $$;
create trigger validate_payment before insert on public.invoice_payments
  for each row execute function public.cf_validate_payment();

create function public.cf_protect_invoice() returns trigger language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 41));
  if tg_op='INSERT' then return new; end if;
  if tg_op='UPDATE' and (new.card_id,new.total_cents,new.installments,new.purchased_on)
    is not distinct from (old.card_id,old.total_cents,old.installments,old.purchased_on)
    then return new; end if;
  if exists(
    select 1 from public.card_installments i join public.invoice_payments p
      using(user_id,card_id,closes_on,due_on)
    where i.user_id=old.user_id and i.purchase_id=old.id
  ) then raise exception 'invoice_has_payment' using errcode='23514'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger protect_invoice before insert or update or delete on public.card_purchases
  for each row execute function public.cf_protect_invoice();
revoke all on function public.cf_validate_payment(), public.cf_protect_invoice() from public,anon,authenticated;

create view public.account_balances with (security_invoker=true) as
select a.id,a.name,a.account_type,a.bank_name,a.opening_balance_cents,
  a.opening_balance_cents + coalesce(t.net,0) - coalesce(p.paid,0) as balance_cents,
  coalesce(p.paid,0) as invoice_paid_cents
from public.accounts a
left join (select user_id,account_id,sum(amount_cents) as net from public.transactions
  where occurred_on <= (now() at time zone 'America/Sao_Paulo')::date group by 1,2) t
  on (t.user_id,t.account_id)=(a.user_id,a.id)
left join (select user_id,account_id,sum(amount_cents) as paid from public.invoice_payments
  where paid_at<=now() group by 1,2) p on (p.user_id,p.account_id)=(a.user_id,a.id);

create view public.invoice_items with (security_invoker=true) as
select i.card_id,i.closes_on,i.due_on,i.purchase_id,i.installment_no,i.installments,i.amount_cents,
  p.description,p.purchased_on,p.responsible
from public.card_installments i join public.card_purchases p on (p.user_id,p.id)=(i.user_id,i.purchase_id);
revoke all on public.account_balances,public.invoice_items from public,anon,authenticated;
grant select on public.account_balances,public.invoice_items to authenticated;
notify pgrst,'reload schema';
