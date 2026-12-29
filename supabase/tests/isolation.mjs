// PostgreSQL local descartável. Nunca conecta a um servidor remoto.
import { PGlite } from '../../.expo/db-test/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = new PGlite();
const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';
await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to authenticated;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
  $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
`);
await db.exec(
  await readFile(
    new URL('../migrations/20261229000100_finance.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec(
  `insert into auth.users values ('${a}'), ('${b}'); set role anon;`,
);
for (const table of ['accounts', 'categories', 'transactions']) {
  await assert.rejects(db.query('select * from ' + table), { code: '42501' });
}
async function login(id) {
  await db.exec(
    `reset role; set role authenticated; set request.jwt.claim.sub = '${id}';`,
  );
  const categories = await db.query('select id from categories');
  assert.equal(categories.rows.length, 5);
  const account = await db.query(
    "insert into accounts(name) values ('Banco') returning id",
  );
  return [account.rows[0].id, categories.rows[0].id];
}
const [accountA, categoryA] = await login(a);
function insert(account, category) {
  return db.query(
    "insert into transactions(description,amount_cents,occurred_on,payment_method,account_id,category_id) values ('Teste',-2590,current_date,'pix',$1,$2)",
    [account, category],
  );
}
await insert(accountA, categoryA);
const [accountB, categoryB] = await login(b);
assert.equal((await db.query('select * from transactions')).rows.length, 0);
assert.equal((await db.query('select * from accounts')).rows.length, 1);
assert.equal((await db.query('delete from transactions')).affectedRows, 0);
await assert.rejects(insert(accountA, categoryB), { code: '23503' });
await assert.rejects(insert(accountB, categoryA), { code: '23503' });
await assert.rejects(
  db.query("insert into accounts(name,user_id) values ('Outro',$1)", [a]),
  { code: '42501' },
);
await assert.rejects(db.query('update categories set user_id=$1', [a]), {
  code: '42501',
});
await insert(accountB, categoryB);
assert.equal((await db.query('select * from transactions')).rows.length, 1);
await db.close();
console.log('OK: categorias, permissões e isolamento entre usuários');
