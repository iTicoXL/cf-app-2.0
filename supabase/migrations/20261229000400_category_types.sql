begin;

alter table public.categories add column kind text not null default 'ambas'
  check (kind in ('receita', 'despesa', 'ambas'));

-- Preservar as categorias personalizadas e todos os vínculos históricos.
update public.categories c set kind = 'despesa'
where c.name in ('Lazer','Investimento','Conta fixa','Conta variável','Empréstimo')
  and not exists (select 1 from public.transactions t
    where t.category_id = c.id and t.amount_cents > 0);

insert into public.categories (user_id, name, kind)
select u.id, label, 'receita' from auth.users u
cross join unnest(array['Salário','Freelance','Reembolso','Rendimentos','Outros']) as label
where not exists (select 1 from public.categories c
  where c.user_id = u.id and lower(trim(c.name)) = lower(label));

create or replace function public.cf_seed_categories() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, kind)
  select new.id, label, 'despesa'
    from unnest(array['Lazer','Investimento','Conta fixa','Conta variável','Empréstimo']) as label
  union all
  select new.id, label, 'receita'
    from unnest(array['Salário','Freelance','Reembolso','Rendimentos','Outros']) as label;
  return new;
end;
$$;

alter table public.transactions
  alter column category_id drop not null,
  add constraint expense_requires_category check (amount_cents > 0 or category_id is not null);

-- Bloquear a alteração do tipo enquanto uma movimentação está sendo vinculada.
create function public.cf_validate_transaction_kind() returns trigger
language plpgsql set search_path = ''
as $$
declare category_kind text;
begin
  select kind into category_kind from public.categories
    where user_id = new.user_id and id = new.category_id for share;
  if (new.amount_cents > 0 and category_kind = 'despesa')
    or (new.amount_cents < 0 and category_kind = 'receita') then
    raise exception 'Categoria incompatível com a movimentação' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cf_transaction_kind before insert or update of category_id, amount_cents, user_id
on public.transactions for each row when (new.category_id is not null)
execute function public.cf_validate_transaction_kind();

create function public.cf_validate_category_kind() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.transactions t
    where t.user_id = old.user_id and t.category_id = old.id and
      ((new.kind = 'receita' and t.amount_cents < 0)
       or (new.kind = 'despesa' and t.amount_cents > 0))) then
    raise exception 'Tipo incompatível com o histórico' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cf_category_kind before update of kind on public.categories
for each row when (old.kind is distinct from new.kind)
execute function public.cf_validate_category_kind();

revoke all on function public.cf_validate_transaction_kind() from public, anon, authenticated;
revoke all on function public.cf_validate_category_kind() from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
