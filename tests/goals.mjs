import assert from 'node:assert/strict';
import { progress } from '../src/features/goals/progress.ts';
const goal = {
  target_cents: 185000,
  initial_cents: 50000,
  deadline: '2027-01-31',
};
const entries = [{ amount_cents: 30000 }, { amount_cents: 12500 }];
assert.deepEqual(progress(goal, entries, goal.deadline), {
  saved: 92500,
  remaining: 92500,
  percent: 50,
  status: 'Em andamento',
});
assert.equal(progress(goal, entries, '2027-02-01').status, 'Prazo vencido');
assert.equal(
  progress({ ...goal, deadline: null }, entries, '2027-02-01').status,
  'Em andamento',
);
assert.equal(
  progress(goal, [{ amount_cents: 134999 }], goal.deadline).percent,
  99.9,
);
assert.deepEqual(progress(goal, [{ amount_cents: 135001 }], '2027-02-01'), {
  saved: 185001,
  remaining: 0,
  percent: 100,
  status: 'Meta atingida',
});
console.log('OK: saldo inicial, aportes, prazo e conclusão de metas');

import {
  filterEntries,
  initialFilters,
} from '../src/features/transactions/filters.ts';
import {
  calculateBudget,
  emptyBudget,
} from '../src/features/planning/budget.ts';
const moved = [
  { id: 'goal-1', amount_cents: -50000 },
  { id: 'goal-2', amount_cents: 12000 },
];
const result = filterEntries(moved, initialFilters, {});
assert.equal(result.deposits, 50000);
assert.equal(result.withdrawals, 12000);
assert.equal(result.income + result.expenses, 0);
for (const type of ['income', 'expense', 'goals']) {
  assert.equal(
    filterEntries(moved, { ...initialFilters, type }, {}).matches.length,
    type === 'goals' ? 2 : 0,
  );
}
assert.deepEqual(
  calculateBudget(emptyBudget, moved),
  calculateBudget(emptyBudget, []),
);
assert.equal(
  progress(goal, [{ amount_cents: 12000, withdrawal: true }], goal.deadline)
    .saved,
  38000,
);
