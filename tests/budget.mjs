import assert from 'node:assert/strict';
import {
  calculateBudget,
  copyRules,
  ruleError,
  toggle,
  emptyBudget,
} from '../src/features/planning/budget.ts';
const fixed = {
  name: 'Contas',
  mode: 'fixed',
  value: 80000,
  categories: ['bills'],
};
const reserve = {
  name: 'Reserva',
  mode: 'percent',
  value: 2500,
  categories: [],
};
const personal = { ...reserve, name: 'Uso pessoal', categories: ['food'] };
const plan = {
  income_ids: ['salary'],
  rules: [fixed, reserve, personal],
  revision: 1,
};
const row = (
  id,
  amount_cents,
  category_id = null,
  reimbursement_cents = 0,
) => ({ id, amount_cents, category_id, reimbursement_cents });
const rows = [
  row('salary', 200000),
  row('extra', 40000),
  row('bill', -81000, 'bills'),
  row('card', -12500, 'food', 8000),
  row('misc', -50, 'other'),
];
const result = calculateBudget(plan, rows);
assert.equal(result.free, 20000);
assert.equal(result.planned, 180000);
assert.deepEqual(result.destinations[0], {
  amount: 80000,
  actual: 81000,
  remaining: -1000,
  share: 40,
});
assert.equal(result.destinations[2].actual, 4500);
assert.equal(result.unassigned, 50);
assert.equal(result.spent, 85550);
assert.equal(
  calculateBudget({ ...plan, income_ids: ['salary', 'salary'] }, rows).income,
  200000,
);
const extra = calculateBudget(
  { ...plan, income_ids: toggle(plan.income_ids, 'extra') },
  rows,
);
assert.equal(extra.destinations[0].amount, 80000);
assert.equal(extra.destinations[1].amount, 60000);
const corrected = calculateBudget(plan, [row('salary', 120000)]);
assert.equal(corrected.free, -20000);
assert.equal(corrected.destinations[1].amount, 30000);
const small = calculateBudget({ ...plan, rules: [reserve] }, [
  row('salary', 102),
]);
assert.equal(small.destinations[0].amount, 26);
assert.equal(small.free, 76);
const example = calculateBudget(
  { ...plan, rules: [{ ...fixed, value: 82000 }] },
  [row('salary', 120000)],
);
assert.equal(example.destinations[0].share.toFixed(2), '68.33');
assert.equal(example.free, 38000);
assert.ok(ruleError({ ...reserve, value: 10001 }, []));
assert.ok(ruleError({ ...reserve, categories: ['bills'] }, [fixed]));
assert.ok(ruleError({ ...reserve, name: ' contas ' }, [fixed]));
const copied = copyRules({ ...emptyBudget, income_ids: ['extra'] }, plan, [
  'food',
]);
assert.deepEqual(copied.income_ids, ['extra']);
assert.equal(copied.revision, 0);
assert.deepEqual(copied.rules[0].categories, []);
assert.deepEqual(plan.rules[0].categories, ['bills']);
assert.equal(calculateBudget(plan, []).missing, 1);
console.log('OK: orçamento misto, reajuste, cópia, gastos pessoais e centavos');
