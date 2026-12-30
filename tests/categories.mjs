import assert from 'node:assert/strict';
import {
  cleanName,
  optionsFor,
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
const typed = [
  { id: '1', name: 'Salário', kind: 'receita' },
  { id: '2', name: 'Lazer', kind: 'despesa' },
  { id: '3', name: 'Outros', kind: 'ambas' },
];
assert.deepEqual(
  optionsFor(typed, 'receita').map((item) => item.id),
  ['', '1', '3'],
);
assert.deepEqual(
  optionsFor(typed, 'despesa').map((item) => item.id),
  ['2', '3'],
);
assert.equal(optionsFor([], 'receita')[0].name, 'Sem categoria');
console.log('OK: tipos, nomes e duplicidade de categorias');
