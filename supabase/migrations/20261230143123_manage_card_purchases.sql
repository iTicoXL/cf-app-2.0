alter table public.card_purchases add column revision bigint not null default 1;

grant update (card_id, category_id, description, responsible, notes, purchased_on,
  total_cents, installments, closing_day, due_day) on public.card_purchases to authenticated;
grant delete on public.card_purchases to authenticated;

create policy edit_own_purchases on public.card_purchases for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy delete_own_purchases on public.card_purchases for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.cf_check_purchase_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.card_id = old.card_id then
    new.closing_day := old.closing_day;
    new.due_day := old.due_day;
  else
    perform 1 from public.credit_cards where user_id = new.user_id and id = new.card_id
      and not archived and closing_day = new.closing_day and due_day = new.due_day for share;
    if not found then raise exception 'card_unavailable' using errcode='23514'; end if;
  end if;
  perform 1 from public.categories where user_id = new.user_id and id = new.category_id
    and kind in ('despesa','ambas') for share;
  if not found then raise exception 'invalid_category' using errcode='23514'; end if;
  new.revision := old.revision + 1;
  return new;
end $$;
revoke all on function public.cf_check_purchase_update() from public, anon, authenticated;
create trigger check_purchase_update before update on public.card_purchases
  for each row execute function public.cf_check_purchase_update();

notify pgrst, 'reload schema';
