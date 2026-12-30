export const periods = {
  all: 'Todo o período',
  today: 'Hoje',
  week: 'Últimos 7 dias',
  month: 'Este mês',
  previous: 'Mês anterior',
  custom: 'Personalizado',
};
export const sorts = {
  recent: 'Mais recentes',
  oldest: 'Mais antigas',
  largest: 'Maior valor',
  smallest: 'Menor valor',
};
export const types = {
  all: 'Todas',
  income: 'Receitas',
  expense: 'Despesas',
  goals: 'Objetivos',
  debts: 'Dívidas e recebimentos',
};
export type Period = keyof typeof periods;
export type Sort = keyof typeof sorts;
export type Interval = { from: string; to: string };
export type Filters = {
  type: keyof typeof types;
  search: string;
  account: string;
  category: string;
  method: string;
  min: number | null;
  max: number | null;
};
export const initialFilters: Filters = {
  type: 'all',
  search: '',
  account: '',
  category: '',
  method: '',
  min: null,
  max: null,
};

export type EntryIndex = {
  id: string;
  occurred_on: string;
  amount_cents: number;
  reimbursement_cents?: number;
  description: string;
  account_id: string | null;
  category_id: string | null;
  payment_method: string;
};

export function intervalFor(
  period: Period,
  day: string,
  custom: Interval,
): Interval {
  if (period === 'custom') return custom;
  if (period === 'all') return { from: '', to: '' };
  if (period === 'today') return { from: day, to: day };
  // Calendar arithmetic in UTC, starting from the user's local calendar day.
  const date = new Date(day + 'T00:00:00Z');
  const iso = (value: Date) => value.toISOString().slice(0, 10);
  if (period === 'week') {
    date.setUTCDate(date.getUTCDate() - 6);
    return { from: iso(date), to: day };
  }
  const month = date.getUTCMonth() - (period === 'previous' ? 1 : 0);
  const year = date.getUTCFullYear();
  return {
    from: iso(new Date(Date.UTC(year, month, 1))),
    to: iso(new Date(Date.UTC(year, month + 1, 0))),
  };
}

export function validateDates(
  from: string | undefined,
  to: string | undefined,
) {
  if (!from || !to) return 'Informe datas válidas no formato DD/MM/AAAA.';
  if (from > to) return 'A data inicial deve ser anterior ou igual à final.';
  return '';
}

export function validateAmounts(min: number | null, max: number | null) {
  if ((min !== null && min < 0) || (max !== null && max < 0))
    return 'Informe os valores sem sinal negativo.';
  if (min !== null && max !== null && min > max)
    return 'O valor mínimo não pode superar o máximo.';
  return '';
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function filterEntries(
  rows: EntryIndex[],
  f: Filters,
  interval: Interval,
) {
  const query = normalize(f.search.trim());
  let income = 0,
    debtIn = 0,
    debtOut = 0,
    deposits = 0,
    withdrawals = 0,
    thirdParty = 0,
    expenses = 0;
  const matches = rows.filter((row) => {
    const amount = row.amount_cents;
    if (interval.from && row.occurred_on < interval.from) return false;
    if (interval.to && row.occurred_on > interval.to) return false;
    const debt = row.id.startsWith('debt-');
    const goal = row.id.startsWith('goal-');
    if (
      f.type !== 'all' &&
      f.type !==
        (debt ? 'debts' : goal ? 'goals' : amount > 0 ? 'income' : 'expense')
    )
      return false;
    if (f.category && (row.category_id ?? 'none') !== f.category) return false;
    if (f.account && row.account_id !== f.account) return false;
    if (f.method && row.payment_method !== f.method) return false;
    if (f.min !== null && Math.abs(amount) < f.min) return false;
    if (f.max !== null && Math.abs(amount) > f.max) return false;
    if (query && !normalize(row.description).includes(query)) return false;
    if (debt) {
      if (amount > 0) debtIn += amount;
      else debtOut -= amount;
      return true;
    }
    if (goal) {
      if (amount > 0) withdrawals += amount;
      else deposits -= amount;
      return true;
    }
    if (amount > 0) income += amount;
    else {
      const share = row.reimbursement_cents ?? 0;
      thirdParty += share;
      expenses += -amount - share;
    }
    return true;
  });
  return {
    matches,
    income,
    expenses,
    debtIn,
    debtOut,
    deposits,
    withdrawals,
    thirdParty,
    balance: income - expenses,
  };
}

export function orderEntries(rows: EntryIndex[], sort: Sort) {
  return [...rows].sort((a, b) => {
    const amount = Math.abs(a.amount_cents) - Math.abs(b.amount_cents);
    if (amount && sort === 'largest') return -amount;
    if (amount && sort === 'smallest') return amount;
    const date = a.occurred_on.localeCompare(b.occurred_on);
    return (sort === 'oldest' ? date : -date) || a.id.localeCompare(b.id);
  });
}

export const pageSize = 25;
export function pageOf<T>(rows: T[], page: number) {
  return rows.slice(page * pageSize, (page + 1) * pageSize);
}
