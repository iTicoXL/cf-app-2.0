import { supabase } from '../../services/supabase';
import { readAll } from '../../services/readAll';
import { today } from '../bills/dates';
import { organize, type Debt, type Payment } from './model';

export async function loadDebts(signal: AbortSignal) {
  const [debts, payments] = await Promise.all([
    readAll<Debt>(
      'personal_debts',
      'id,person,description,receivable,total_cents,prior_cents,due_on,opening_account,opened_on',
      signal,
    ),
    readAll<Payment>(
      'debt_payments',
      'id,debt_id,account_id,paid_on,amount_cents',
      signal,
    ),
  ]);
  return organize(debts, payments, today());
}
export async function saveDebt(values: Omit<Debt, 'id'>, id?: string) {
  if (!supabase) throw Error();
  const { person, description, total_cents, prior_cents, due_on } = values;
  const table = supabase.from('personal_debts');
  const { error } = await (
    id
      ? table
          .update({ person, description, total_cents, prior_cents, due_on })
          .eq('id', id)
      : table.insert(values)
  )
    .select('id')
    .single();
  if (error) throw error;
}
export async function pay(values: Omit<Payment, 'id'>) {
  if (!supabase) throw Error();
  const { error } = await supabase
    .from('debt_payments')
    .insert(values)
    .select('id')
    .single();
  if (error) throw error;
}
export async function remove(debt: Debt, item?: Payment) {
  if (!supabase) throw Error();
  const query = item
    ? supabase
        .from('debt_payments')
        .delete()
        .eq('id', item.id)
        .eq('debt_id', debt.id)
    : supabase
        .from('personal_debts')
        .delete()
        .eq('id', debt.id)
        .eq('total_cents', debt.total_cents);
  const { error } = await query.select('id').single();
  if (error) throw error;
}
