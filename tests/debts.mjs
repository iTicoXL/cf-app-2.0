import assert from 'node:assert/strict';
import { organize } from '../src/features/debts/model.ts';
import {
  filterEntries,
  initialFilters,
} from '../src/features/transactions/filters.ts';
import {
  calculateBudget,
  emptyBudget,
} from '../src/features/planning/budget.ts';
const day = '2026-12-30';
const original = {
  id: 'a',
  person: 'Ana',
  total_cents: 50000,
  prior_cents: 5000,
  due_on: '2026-12-29',
};
const rows = organize(
  [
    original,
    { ...original, id: 'b', due_on: null },
    { ...original, id: 'c', due_on: day },
    { ...original, id: 'd' },
  ],
  [
    { debt_id: 'a', amount_cents: 20000, paid_on: day },
    { debt_id: 'd', amount_cents: 45000, paid_on: day },
  ],
  day,
);
assert.deepEqual(
  rows.map((r) => r.status),
  ['Em atraso', 'Vence hoje', 'Parcial', 'Quitado'],
);
assert.equal(rows[0].remaining, 25000);
assert.equal(rows[3].remaining, 0);
const movements = [
  { id: 'debt-open-1', amount_cents: -50000 },
  { id: 'debt-pay-2', amount_cents: 20000 },
];
const result = filterEntries(
  movements,
  { ...initialFilters, type: 'debts' },
  {},
);
assert.equal(result.debtIn, 20000);
assert.equal(result.debtOut, 50000);
assert.equal(result.income + result.expenses, 0);
for (const type of ['income', 'expense', 'goals'])
  assert.equal(
    filterEntries(movements, { ...initialFilters, type }, {}).matches.length,
    0,
  );
assert.deepEqual(
  calculateBudget(emptyBudget, movements),
  calculateBudget(emptyBudget, []),
);
console.log('OK: dívidas, vencimentos, baixas e filtros de recebimentos');
