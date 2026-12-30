import assert from 'node:assert/strict';
import { methods, prepareEntry } from '../src/features/transactions/entry.ts';
import { parseCents } from '../src/utils/money.ts';
import { dueDates } from '../src/features/bills/dates.ts';

const base = {
  kind: 'receita',
  description: ' Salário ',
  cents: parseCents('1.200,09'),
  date: dueDates('29/02/2028', 1)[0],
  account: 'principal',
  category: 'renda',
  payment: 'pix',
  notes: ' ',
  responsible: '',
};
assert.deepEqual(prepareEntry(base).record, {
  description: 'Salário',
  amount_cents: 120009,
  occurred_on: '2028-02-29',
  account_id: 'principal',
  category_id: 'renda',
  payment_method: 'pix',
  notes: null,
  responsible: null,
});
for (const payment of Object.keys(methods)) {
  const { record } = prepareEntry({
    ...base,
    kind: 'despesa',
    description: 'Mercado',
    payment,
    notes: ' teste ',
    responsible: ' Ana ',
  });
  assert.equal(record.amount_cents, -120009);
  assert.equal(record.payment_method, payment);
  assert.equal(record.notes, 'teste');
  assert.equal(record.responsible, 'Ana');
}
assert.equal(prepareEntry({ ...base, category: '' }).record.category_id, null);
for (const invalid of [
  { description: '  ' },
  { description: 'a'.repeat(201) },
  { account: '' },
  { kind: 'despesa', category: '' },
  { payment: '' },
  { date: dueDates('31/04/2027', 1)[0] },
  { cents: null },
  { cents: 0 },
  { cents: -1 },
  { cents: 1.2 },
]) {
  assert.ok(prepareEntry({ ...base, ...invalid }).error);
}
console.log(
  'OK: cadastro de receitas e despesas, campos opcionais e validação',
);
