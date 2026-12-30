import type { Payment } from '../transactions/entry';
export const recurrences = {
  once: 'Única',
  fixed: 'Mensal fixa',
  variable: 'Mensal variável',
  limited: 'Prazo determinado',
};
export type Recurrence = keyof typeof recurrences;
export type Bill = {
  id: string;
  name: string;
  amount_cents: number;
  due_on: string;
  paid_on: string | null;
  recurrence: Recurrence;
  payment_method: Payment | null;
  account_id: string | null;
  category_id: string | null;
  card_id: string | null;
  settlement_id: string | null;
  paid_cents: number | null;
  settled_method: Payment | null;
};
export const billColumns =
  'id,name,amount_cents,due_on,paid_on,recurrence,payment_method,account_id,category_id,card_id,settlement_id,paid_cents,settled_method';
export function billValue(bill: Bill) {
  return String(bill.amount_cents).padStart(3, '0').replace(/(..)$/, ',$1');
}
export function billError(error: { code: string; message: string } | null) {
  if (error?.message === 'future_bill_payment')
    return 'A data da baixa não pode ser futura.';
  if (error?.message === 'bill_unavailable' || error?.code === '23505')
    return 'Esta conta já foi paga ou ficou indisponível. Confira o histórico.';
  if (
    error?.message === 'bill_link_locked' ||
    (error?.code === '23514' && error.message.includes('transactions_check'))
  )
    return 'Uma despesa vinculada deve continuar sendo uma saída bancária.';
  return '';
}
