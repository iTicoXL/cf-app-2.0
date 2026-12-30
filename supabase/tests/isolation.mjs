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
  await readFile(
    new URL('../migrations/20261229000200_accounts.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec(
  await readFile(
    new URL('../migrations/20261229000300_bills.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec(
  `insert into auth.users values ('${a}'), ('${b}'); set role anon;`,
);
for (const table of ['accounts', 'categories', 'transactions', 'bills']) {
  await assert.rejects(db.query('select * from ' + table), { code: '42501' });
}
async function login(id) {
  await db.exec(
    `reset role; set role authenticated; set request.jwt.claim.sub = '${id}';`,
  );
  const categories = await db.query('select id from categories');
  assert.equal(categories.rows.length, 5);
  const account = await db.query(
    "insert into accounts(name, bank_name, account_type, opening_balance_cents) values ('Principal','Banco','Corrente',-1050) returning id, opening_balance_cents",
  );
  assert.equal(account.rows[0].opening_balance_cents, -1050);
  await assert.rejects(
    db.query(
      "insert into accounts(name,bank_name) values ('Principal','Banco')",
    ),
    { code: '23505' },
  );
  await assert.rejects(
    db.query("insert into accounts(name,bank_name) values ('Inválida','  ')"),
    { code: '23514' },
  );
  await assert.rejects(
    db.query(
      "insert into accounts(name,bank_name,account_type) values ('Inválida','Banco','X')",
    ),
    { code: '23514' },
  );
  return [account.rows[0].id, categories.rows[0].id];
}
const [accountA, categoryA] = await login(a);
await db.exec(
  "insert into bills(name,amount_cents,due_on) values ('Luz',12090,current_date)",
);
assert.equal(
  (await db.query('update bills set paid_on=current_date')).affectedRows,
  1,
);
assert.equal((await db.query('update bills set paid_on=null')).affectedRows, 1);
await assert.rejects(
  db.query(
    "insert into bills(name,amount_cents,due_on) values ('Gás',0,current_date)",
  ),
  { code: '23514' },
);
function insert(account, category) {
  return db.query(
    "insert into transactions(description,amount_cents,occurred_on,payment_method,account_id,category_id) values ('Teste',-2590,current_date,'pix',$1,$2)",
    [account, category],
  );
}
await insert(accountA, categoryA);
await assert.rejects(
  db.query('delete from categories where id=$1', [categoryA]),
  { code: '23503' },
);
const {
  rows: [custom],
} = await db.query(
  "insert into categories(name) values ('Transporte') returning id",
);
await assert.rejects(
  db.query("insert into categories(name) values ('Transporte')"),
  { code: '23505' },
);
assert.equal(
  (
    await db.query(
      "update categories set name='Mobilidade' where id=$1 returning name",
      [custom.id],
    )
  ).rows[0].name,
  'Mobilidade',
);
const [accountB, categoryB] = await login(b);
assert.equal(
  (
    await db.query("update categories set name='Outra' where id=$1", [
      custom.id,
    ])
  ).affectedRows,
  0,
);
assert.equal(
  (await db.query('delete from categories where id=$1', [custom.id]))
    .affectedRows,
  0,
);
await db.query("insert into categories(name) values ('Mobilidade')");
assert.equal(
  (
    await db.query(
      "delete from categories where name='Mobilidade' returning id",
    )
  ).rows.length,
  1,
);
assert.equal((await db.query('select * from bills')).rows.length, 0);
assert.equal(
  (await db.query('update bills set paid_on=current_date')).affectedRows,
  0,
);
assert.equal((await db.query('select * from transactions')).rows.length, 0);
assert.equal((await db.query('select * from accounts')).rows.length, 1);
assert.equal((await db.query('delete from transactions')).affectedRows, 0);
await assert.rejects(insert(accountA, categoryB), { code: '23503' });
await assert.rejects(insert(accountB, categoryA), { code: '23503' });
await assert.rejects(
  db.query(
    "insert into accounts(name,bank_name,user_id) values ('Outro','Banco',$1)",
    [a],
  ),
  { code: '42501' },
);
await assert.rejects(db.query('update categories set user_id=$1', [a]), {
  code: '42501',
});
await insert(accountB, categoryB);
assert.equal((await db.query('select * from transactions')).rows.length, 1);
await db.close();
console.log('OK: categorias, permissões e isolamento entre usuários');
