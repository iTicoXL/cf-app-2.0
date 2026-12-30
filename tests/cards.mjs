import assert from 'node:assert/strict';
import { projectedLimit } from '../src/features/cards/limits.ts';
assert.equal(projectedLimit(5000, 6000), -1000);
assert.equal(projectedLimit(5000, 6000, 4000), 3000);
assert.equal(projectedLimit(5000, 4000, 4000), 5000);
assert.equal(projectedLimit(5000, null), null);
import { cardDraft, prepareCard } from '../src/features/cards/card.ts';
import { parseCents } from '../src/utils/money.ts';

const card = (amount = '2.500,09', closing = '31', due = '05') =>
  prepareCard('  Meu   cartão ', ' Banco ', parseCents(amount), closing, due);
assert.deepEqual(card().record, {
  name: 'Meu cartão',
  bank_name: 'Banco',
  limit_cents: 250009,
  closing_day: 31,
  due_day: 5,
});
for (const amount of ['0', '-12', '1,231', '', '1.23'])
  assert.ok(card(amount).error);
for (const day of ['', '00', '32', '1.5', '-1', 'ab']) {
  assert.ok(card('1', day).error);
  assert.ok(card('1', '1', day).error);
}
assert.ok(prepareCard(' ', 'Banco', 1, '1', '31').error);
assert.ok(prepareCard('Nome', ' ', 1, '1', '31').error);
assert.equal(card('0,01', '1', '31').record.limit_cents, 1);
for (const amount of ['0,01', '2.500,09', '100']) {
  const record = card(amount).record;
  const draft = cardDraft(record);
  assert.deepEqual(
    prepareCard(
      draft.name,
      draft.bank,
      parseCents(draft.limit),
      draft.closing,
      draft.due,
    ).record,
    record,
  );
}
console.log('OK: cadastro e edição de cartões, limites e dias da fatura');
