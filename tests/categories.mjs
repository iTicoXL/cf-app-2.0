import assert from 'node:assert/strict';
import {
  cleanName,
  validateName,
  duplicateMessage,
} from '../src/features/categories/names.ts';
const list = [
  { id: '1', name: 'Conta variável' },
  { id: '2', name: 'Lazer' },
];
assert.equal(cleanName('  Casa   e  jardim '), 'Casa e jardim');
assert.equal(
  validateName(' CONTA  VARIÁVEL '.normalize('NFD'), list),
  duplicateMessage,
);
assert.equal(validateName('lazer', list, '1'), duplicateMessage);
assert.equal(validateName('LAZER', list, '2'), '');
assert.ok(validateName('   ', list));
assert.ok(validateName('x'.repeat(101), list));
assert.equal(validateName('Alimentação', list), '');
console.log('OK: nomes e duplicidade de categorias');
