begin;

-- Uma gravação atômica por mês. Valores fixos em centavos e percentuais
-- em centésimos de ponto percentual. Os gastos reais não são copiados.
create table public.monthly_budgets (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month_start date not null check (extract(day from month_start)=1),
  income_ids uuid[] not null check (cardinality(income_ids)>0 and array_ndims(income_ids)=1),
  rules jsonb not null check (jsonb_typeof(rules)='array' and jsonb_array_length(rules)>0),
  revision bigint not null default 1,
  primary key(user_id,month_start)
);
alter table public.monthly_budgets enable row level security;
revoke all on public.monthly_budgets from public,anon,authenticated;
grant select,insert on public.monthly_budgets to authenticated;
grant update(income_ids,rules) on public.monthly_budgets to authenticated;
create policy own_monthly_budgets on public.monthly_budgets for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.cf_validate_budget() returns trigger language plpgsql set search_path='' as $$
declare
  base numeric;
  income_count integer;
  planned numeric:=0;
  rule jsonb;
  value numeric;
  assigned uuid[]:='{}';
  names text[]:='{}';
  label text;
  category uuid;
begin
  if new.user_id is distinct from auth.uid() then raise exception 'invalid_owner' using errcode='42501'; end if;
  select sum(amount_cents),count(*) into base,income_count from public.transactions
    where user_id=auth.uid() and id=any(new.income_ids) and amount_cents>0
      and occurred_on>=new.month_start and occurred_on<new.month_start+interval '1 month';
  if income_count<>cardinality(new.income_ids) or base>9007199254740991 then
    raise exception 'invalid_income' using errcode='23514';
  end if;
  for rule in select jsonb_array_elements(new.rules) loop
    label:=lower(trim(rule->>'name'));
    if jsonb_typeof(rule->'name') is distinct from 'string' or length(label) not between 1 and 80
      or label=any(names) or coalesce(rule->>'mode','') not in ('fixed','percent')
      or jsonb_typeof(rule->'value') is distinct from 'number'
      or jsonb_typeof(rule->'categories') is distinct from 'array'
    then raise exception 'invalid_rule' using errcode='23514'; end if;
    names:=array_append(names,label);
    value:=(rule->>'value')::numeric;
    if value<>trunc(value) or value<1 or value>9007199254740991
      or (rule->>'mode'='percent' and value>10000)
    then raise exception 'invalid_value' using errcode='23514'; end if;
    planned:=planned+case when rule->>'mode'='fixed' then value else round(base*value/10000) end;
    for category in select jsonb_array_elements_text(rule->'categories')::uuid loop
      if category=any(assigned) or not exists(
        select 1 from public.categories where user_id=auth.uid() and id=category and kind in ('despesa','ambas')
      ) then raise exception 'invalid_budget_category' using errcode='23514'; end if;
      assigned:=array_append(assigned,category);
    end loop;
  end loop;
  if planned>base then raise exception 'budget_exceeded' using errcode='23514'; end if;
  new.revision:=case when tg_op='INSERT' then 1 else old.revision+1 end;
  return new;
end $$;
create trigger validate_monthly_budget before insert or update on public.monthly_budgets
  for each row execute function public.cf_validate_budget();
revoke all on function public.cf_validate_budget() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
