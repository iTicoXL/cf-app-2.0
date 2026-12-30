begin;

alter table public.bills
  add unique (user_id,id),
  add column recurrence text not null default 'once' check (recurrence in ('once','fixed','variable','limited')),
  add column series_id uuid not null default gen_random_uuid(),
  add column anchor_day smallint check (anchor_day between 1 and 31),
  add column payment_method text check (payment_method in ('pix','dinheiro','debito','transferencia','credito')),
  add column category_id uuid,
  add column account_id uuid,
  add column card_id uuid,
  add column settlement_id text,
  add column paid_cents bigint,
  add column settled_method text,
  add foreign key (user_id,category_id) references public.categories(user_id,id),
  add foreign key (user_id,account_id) references public.accounts(user_id,id),
  add foreign key (user_id,card_id) references public.credit_cards(user_id,id),
  add unique (user_id,series_id,due_on),
  add check (recurrence not in ('fixed','variable') or anchor_day is not null),
  add check (payment_method is null or
    (payment_method='credito' and card_id is not null and account_id is null) or
    (payment_method<>'credito' and account_id is not null and card_id is null));

alter table public.transactions add column bill_id uuid,
  add foreign key (user_id,bill_id) references public.bills(user_id,id),
  add check (bill_id is null or (amount_cents<0 and payment_method<>'credito'));
alter table public.card_purchases add column bill_id uuid,
  add foreign key (user_id,bill_id) references public.bills(user_id,id);
create unique index transaction_bill on public.transactions(user_id,bill_id) where bill_id is not null;
create unique index purchase_bill on public.card_purchases(user_id,bill_id) where bill_id is not null;

-- Preenche meses faltantes, sempre usando o dia original, inclusive após fevereiro.
create function public.ensure_bill_month(p_month date) returns void
language plpgsql set search_path='' as $$
begin
  if p_month is null or p_month not between date '1000-01-01' and date '9999-12-01' then
    raise exception 'invalid_month' using errcode='23514';
  end if;
  insert into public.bills(name,amount_cents,due_on,recurrence,series_id,anchor_day,
    payment_method,category_id,account_id,card_id)
  select b.name,b.amount_cents,least(m::date+(b.anchor_day-1),(m+interval '1 month')::date-1),
    b.recurrence,b.series_id,b.anchor_day,b.payment_method,b.category_id,b.account_id,b.card_id
  from (
    select distinct on (series_id) * from public.bills
    where user_id=auth.uid() and recurrence in ('fixed','variable')
    order by series_id,due_on desc
  ) b cross join lateral generate_series(
    date_trunc('month',b.due_on::timestamp)+interval '1 month',
    least(date_trunc('month',p_month::timestamp),date_trunc('month',b.due_on::timestamp)+interval '120 months'),
    interval '1 month') m
  on conflict(user_id,series_id,due_on) do nothing;
end $$;
revoke all on function public.ensure_bill_month(date) from public,anon;
grant execute on function public.ensure_bill_month(date) to authenticated;

-- Permite desfazer uma baixa antiga sem vínculo, mas protege os novos vínculos.
create function public.cf_guard_bill() returns trigger language plpgsql set search_path='' as $$
begin
  if pg_trigger_depth()=1 then
    if new.settlement_id is not null or new.paid_cents is not null or new.settled_method is not null
      or new.paid_on is not null or (tg_op='UPDATE' and old.settlement_id is not null) then
      raise exception 'use_bill_entry' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
create trigger guard_bill before insert or update of paid_on,paid_cents,settlement_id,settled_method
  on public.bills for each row execute function public.cf_guard_bill();

-- A atualização condicional bloqueia a linha do vencimento. Duas baixas simultâneas
-- (inclusive em tabelas diferentes) não conseguem pagar a mesma conta.
create function public.cf_sync_bill() returns trigger language plpgsql set search_path='' as $$
declare
  target uuid;
  ref text;
  amount bigint;
  day_paid date;
  method text;
  next_month date;
begin
  if tg_op='DELETE' then
    if old.bill_id is not null then
      update public.bills set paid_on=null,paid_cents=null,settlement_id=null,settled_method=null
        where user_id=old.user_id and id=old.bill_id
          and settlement_id=(case when tg_table_name='card_purchases' then 'card-' else '' end)||old.id::text;
    end if;
    return old;
  end if;
  if tg_op='UPDATE' and new.bill_id is distinct from old.bill_id then
    raise exception 'bill_link_locked' using errcode='23514';
  end if;
  target:=new.bill_id;
  if target is null then return new; end if;
  if tg_table_name='card_purchases' then
    ref:='card-'||new.id::text;
    amount:=new.total_cents; day_paid:=new.purchased_on; method:='credito';
  else
    ref:=new.id::text;
    amount:=-new.amount_cents; day_paid:=new.occurred_on; method:=new.payment_method;
  end if;
  if day_paid>(now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'future_bill_payment' using errcode='23514';
  end if;
  update public.bills set paid_on=day_paid,paid_cents=amount,settlement_id=ref,settled_method=method
    where id=target and user_id=new.user_id
      and ((tg_op='INSERT' and paid_on is null) or (tg_op='UPDATE' and settlement_id=ref))
    returning case when recurrence in ('fixed','variable') then
      (date_trunc('month',due_on::timestamp)+interval '1 month')::date end into next_month;
  if not found then raise exception 'bill_unavailable' using errcode='23514'; end if;
  if next_month is not null and tg_op='INSERT' then perform public.ensure_bill_month(next_month); end if;
  return new;
end $$;
create trigger sync_bill after insert or update or delete on public.transactions
  for each row execute function public.cf_sync_bill();
create trigger sync_bill after insert or update or delete on public.card_purchases
  for each row execute function public.cf_sync_bill();
revoke all on function public.cf_guard_bill(),public.cf_sync_bill() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
