import assert from 'node:assert/strict';
import {
  filterEntries,
  initialFilters,
  intervalFor,
  orderEntries,
  pageOf,
  validateAmounts,
  validateDates,
} from '../src/features/transactions/filters.ts';
const all = { from: '', to: '' };
const period = (key, date) => intervalFor(key, date, all);
assert.deepEqual(period('previous', '2027-01-10'), {
  from: '2026-12-01',
  to: '2026-12-31',
});
assert.deepEqual(period('month', '2028-02-19'), {
  from: '2028-02-01',
  to: '2028-02-29',
});
assert.deepEqual(period('week', '2027-01-02'), {
  from: '2026-12-27',
  to: '2027-01-02',
});
assert.deepEqual(period('today', '2027-01-02'), {
  from: '2027-01-02',
  to: '2027-01-02',
});
assert.ok(validateDates(undefined, '2027-01-01'));
assert.ok(validateDates('2027-01-02', '2027-01-01'));
assert.equal(validateDates('2027-01-01', '2027-01-01'), '');
assert.ok(validateAmounts(-5, 100));
assert.ok(validateAmounts(200, 100));
assert.equal(validateAmounts(100, 100), '');

const rows = [
  ['a', 'Salário', 200000, '2026-12-27', null, 'b1', 'pix'],
  ['b', 'Cinema', -5000, '2026-12-26', 'lazer', 'b1', 'debito'],
  ['c', 'Viagem', -50000, '2027-01-02', 'lazer', 'b2', 'pix'],
  ['d', 'Cinema', -1000, '2027-01-01', 'lazer', 'b2', 'credito'],
  ['e', 'Reembolso', 5000, '2027-01-03', 'estorno', 'b2', 'pix'],
].map(
  ([
    id,
    description,
    amount_cents,
    occurred_on,
    category_id,
    account_id,
    payment_method,
  ]) => ({
    id,
    description,
    amount_cents,
    occurred_on,
    category_id,
    account_id,
    payment_method,
  }),
);
const result = (filters = {}, range = all) =>
  filterEntries(rows, { ...initialFilters, ...filters }, range);
const ids = (items) => items.map((i) => i.id).join('');
assert.equal(result().income, 205000);
assert.equal(result().expenses, 56000);
assert.equal(result().balance, 149000);
assert.equal(result({ type: 'expense' }).balance, -56000);
assert.equal(result({ type: 'income' }).expenses, 0);
assert.equal(
  ids(result({ category: 'none', search: ' SALARIO ' }).matches),
  'a',
);
assert.equal(
  ids(
    result({
      type: 'expense',
      category: 'lazer',
      account: 'b2',
      method: 'pix',
      min: 50000,
      max: 50000,
    }).matches,
  ),
  'c',
);
assert.equal(ids(result({}, period('week', '2027-01-02')).matches), 'acd');
assert.equal(
  ids(
    result(
      {},
      intervalFor('custom', '2027-01-02', {
        from: '2026-12-26',
        to: '2026-12-26',
      }),
    ).matches,
  ),
  'b',
);
assert.equal(result({ type: 'expense', category: 'none' }).balance, 0);
assert.equal(ids(orderEntries(rows, 'recent')), 'ecdab');
assert.equal(ids(orderEntries(rows, 'oldest')), 'badce');
assert.equal(ids(orderEntries(rows, 'largest')), 'acebd');
assert.equal(ids(orderEntries(rows, 'smallest')), 'debca');
const many = Array.from({ length: 1027 }, (_, i) => ({
  ...rows[0],
  id: String(i),
  amount_cents: i + 1,
}));
const totals = filterEntries(many, initialFilters, all);
assert.equal(totals.balance, (1027 * 1028) / 2);
assert.equal(pageOf(totals.matches, 0).length, 25);
assert.equal(pageOf(totals.matches, 41).length, 2);
assert.equal(
  pageOf(orderEntries(totals.matches, 'largest'), 0)[0].amount_cents,
  1027,
);
console.log(
  'OK: intervalos, filtros combinados, quatro ordenações e totais de 1.027 registros',
);
