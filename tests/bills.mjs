import assert from 'node:assert/strict';
import { dueDates, shiftMonth } from '../src/features/bills/dates.ts';
assert.deepEqual(dueDates('31/01/2028', 3), [
  '2028-01-31',
  '2028-02-29',
  '2028-03-31',
]);
assert.deepEqual(dueDates('31/12/2026', 3), [
  '2026-12-31',
  '2027-01-31',
  '2027-02-28',
]);
for (const input of [
  '31/04/2026',
  '29/02/2027',
  '00/11/2027',
  '01/13/2026',
  '',
])
  assert.deepEqual(dueDates(input, 1), []);
assert.deepEqual(dueDates('10/02/2027', 0), []);
assert.equal(shiftMonth('2027-01', -1), '2026-12');
console.log('OK: vencimentos mensais e datas inválidas');
