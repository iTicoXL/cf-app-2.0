import assert from 'node:assert/strict';
import { parseCents } from '../src/utils/money.ts';

for (const [input, expected] of [
  ['0', 0],
  ['0,01', 1],
  ['-10,50', -1050],
  ['12,3', 1230],
  ['1.234,56', 123456],
  ['1000', 100000],
  [' 5 ', 500],
  ['1.000.000', 100000000],
])
  assert.equal(parseCents(input), expected, input);
for (const input of [
  '',
  '-',
  '1,234',
  '2.50',
  '3,',
  '1 2',
  '1e3',
  '1.00,30',
  '99999999999999999',
]) {
  assert.equal(parseCents(input), null, input);
}
console.log('OK: saldos em centavos');
