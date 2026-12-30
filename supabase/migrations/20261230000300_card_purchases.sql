begin;

create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null,
  category_id uuid not null,
  description text not null check (length(trim(description)) between 1 and 200),
  responsible text check (length(trim(responsible)) between 1 and 100),
  purchased_on date not null check (purchased_on between date '1000-01-01' and date '9989-12-31'),
  total_cents bigint not null check (total_cents between 1 and 9007199254740991),
  installments integer not null check (installments between 1 and 120 and installments <= total_cents),
  closing_day smallint not null,
  due_day smallint not null,
  created_at timestamptz not null default now(),
  foreign key (user_id,card_id) references public.credit_cards(user_id,id) on delete restrict,
  foreign key (user_id,category_id) references public.categories(user_id,id) on delete restrict
);
create index card_purchase_history on public.card_purchases(user_id,card_id,purchased_on desc,created_at desc);
alter table public.card_purchases enable row level security;
revoke all on public.card_purchases from public, anon, authenticated;
grant select, insert on public.card_purchases to authenticated;
create policy read_purchases on public.card_purchases for select to authenticated using (user_id=(select auth.uid()));
create policy add_purchases on public.card_purchases for insert to authenticated with check (user_id=(select auth.uid()));

-- O cliente envia as datas exibidas na prévia. Recuse um cartão alterado ou arquivado.
create function public.cf_check_purchase() returns trigger language plpgsql set search_path='' as $$
begin
  perform 1 from public.credit_cards where user_id=new.user_id and id=new.card_id
    and not archived and closing_day=new.closing_day and due_day=new.due_day for share;
  if not found then raise exception 'card_unavailable' using errcode='23514'; end if;
  perform 1 from public.categories where user_id=new.user_id and id=new.category_id
    and kind in ('despesa','ambas') for share;
  if not found then raise exception 'invalid_category' using errcode='23514'; end if;
  return new;
end $$;
create trigger check_purchase before insert on public.card_purchases
  for each row execute function public.cf_check_purchase();

create function public.cf_check_purchase_category() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.card_purchases where user_id=new.user_id and category_id=new.id)
    then raise exception 'category_in_use' using errcode='23514'; end if;
  return new;
end $$;
create trigger check_purchase_category before update of kind on public.categories
  for each row when (new.kind='receita' and old.kind<>new.kind)
  execute function public.cf_check_purchase_category();
revoke all on function public.cf_check_purchase(), public.cf_check_purchase_category() from public, anon, authenticated;

-- Uma única compra gera todas as parcelas, sem duplicar despesas ou depender do cartão atual.
create view public.card_installments with (security_invoker=true) as
with cycles as (
  select p.*, n as installment_no,
    date_trunc('month',p.purchased_on::timestamp)::date as start_month
  from public.card_purchases p cross join lateral generate_series(1,p.installments) n
), months as (
  select *, (start_month + make_interval(months => installment_no - 1 +
    case when purchased_on >= least(start_month + (closing_day-1),
      (start_month + interval '1 month')::date - 1) then 1 else 0 end))::date as closing_month
  from cycles
), deadlines as (
  select *, (closing_month + make_interval(months => case when due_day <= closing_day then 1 else 0 end))::date as due_month
  from months
)
select user_id,card_id,id as purchase_id, installment_no, installments,
  total_cents / installments + case when installment_no <= total_cents % installments then 1 else 0 end as amount_cents,
  least(closing_month + (closing_day-1), (closing_month + interval '1 month')::date-1) as closes_on,
  least(due_month + (due_day-1), (due_month + interval '1 month')::date-1) as due_on
from deadlines;
revoke all on public.card_installments from public,anon,authenticated;
grant select on public.card_installments to authenticated;
notify pgrst,'reload schema';
commit;
