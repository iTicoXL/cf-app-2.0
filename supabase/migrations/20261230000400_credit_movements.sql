begin;

alter table public.card_purchases add column notes text;

-- A compra aparece uma só vez, sem gravar um débito em transactions.
create view public.movement_history with (security_invoker=true) as
select t.id::text as id, t.description, t.occurred_on, t.amount_cents,
       t.category_id, t.account_id, t.payment_method, t.notes, t.responsible,
       jsonb_build_object('name',a.name) as accounts,
       case when c.id is not null then jsonb_build_object('name',c.name) end as categories,
       null::text as card_name, null::integer as installments
from public.transactions t
join public.accounts a on (a.user_id,a.id)=(t.user_id,t.account_id)
left join public.categories c on (c.user_id,c.id)=(t.user_id,t.category_id)
union all
select 'card-' || p.id::text, p.description, p.purchased_on, -p.total_cents,
       p.category_id, null::uuid, 'credito', p.notes, p.responsible,
       null::jsonb, jsonb_build_object('name',c.name), k.name, p.installments
from public.card_purchases p
join public.credit_cards k on (k.user_id,k.id)=(p.user_id,p.card_id)
join public.categories c on (c.user_id,c.id)=(p.user_id,p.category_id);

revoke all on public.movement_history from public,anon,authenticated;
grant select on public.movement_history to authenticated;
notify pgrst,'reload schema';
commit;
