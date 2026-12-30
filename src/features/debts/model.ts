export type Debt = {
  id: string;
  person: string;
  description: string;
  receivable: boolean;
  total_cents: number;
  prior_cents: number;
  due_on: string | null;
  opening_account: string | null;
  opened_on: string | null;
};
export type Payment = {
  id: string;
  debt_id: string;
  paid_on: string;
  account_id: string;
  amount_cents: number;
};
export function summarize(debt: Debt, payments: Payment[], day: string) {
  const paid = payments.reduce(
    (total, item) => total + item.amount_cents,
    debt.prior_cents,
  );
  const remaining = debt.total_cents - paid;
  const status =
    remaining === 0
      ? 'Quitado'
      : debt.due_on && debt.due_on < day
        ? 'Em atraso'
        : debt.due_on === day
          ? 'Vence hoje'
          : paid
            ? 'Parcial'
            : 'Pendente';
  return { debt, payments, paid, remaining, status };
}
export type Summary = ReturnType<typeof summarize>;
export function organize(debts: Debt[], payments: Payment[], day: string) {
  const grouped = new Map<string, Payment[]>();
  for (const item of [...payments].sort((a, b) =>
    b.paid_on.localeCompare(a.paid_on),
  )) {
    const group = grouped.get(item.debt_id) ?? [];
    group.push(item);
    grouped.set(item.debt_id, group);
  }
  return debts
    .map((d) => summarize(d, grouped.get(d.id) ?? [], day))
    .sort(
      (a, b) =>
        Number(!a.remaining) - Number(!b.remaining) ||
        (a.debt.due_on ?? '9999').localeCompare(b.debt.due_on ?? '9999') ||
        a.debt.person.localeCompare(b.debt.person, 'pt-BR'),
    );
}
