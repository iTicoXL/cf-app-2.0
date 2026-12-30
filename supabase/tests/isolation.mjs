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
await db.query(
  "insert into transactions(description,amount_cents,occurred_on,payment_method,account_id,category_id,notes,responsible) values ('Serviço',102590,current_date,'transferencia',$1,$2,'Projeto','Ana')",
  [accountA, categoryA],
);
const history = await db.query(`
  select t.amount_cents, t.notes, t.responsible, a.name as account_name, c.id as category_id
  from transactions t
  join accounts a on a.id=t.account_id and a.user_id=t.user_id
  join categories c on c.id=t.category_id and c.user_id=t.user_id
  order by t.amount_cents
`);
assert.deepEqual(
  history.rows.map((row) => row.amount_cents),
  [-2590, 102590],
);
assert.equal(history.rows[1].responsible, 'Ana');
assert.equal(history.rows[1].notes, 'Projeto');
assert.equal(history.rows[1].account_name, 'Principal');
assert.equal(history.rows[1].category_id, categoryA);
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
// Aplicar a atualização após criar lançamentos dos dois tipos no esquema antigo.
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261229000400_category_types.sql', import.meta.url),
    'utf8',
  ),
);
const c = '00000000-0000-4000-8000-000000000003';
await db.exec(
  `insert into auth.users values ('${c}'); set role authenticated; set request.jwt.claim.sub = '${c}'`,
);
assert.deepEqual(
  (
    await db.query(
      'select kind,count(*)::int as n from categories group by kind order by kind',
    )
  ).rows,
  [
    { kind: 'despesa', n: 5 },
    { kind: 'receita', n: 5 },
  ],
);
await db.exec(`set request.jwt.claim.sub = '${a}'`);
assert.equal(
  (await db.query('select kind from categories where id=$1', [categoryA]))
    .rows[0].kind,
  'ambas',
);
assert.equal(
  (await db.query('select count(*)::int as n from transactions')).rows[0].n,
  2,
);
await assert.rejects(
  db.query("update categories set kind='receita' where id=$1", [categoryA]),
  { code: '23514' },
);
await db.exec(`set request.jwt.claim.sub = '${b}'`);
const salary = (
  await db.query(
    "select id from categories where name='Salário' and kind='receita'",
  )
).rows[0].id;
const income = (category) =>
  db.query(
    "insert into transactions(description,amount_cents,occurred_on,payment_method,account_id,category_id) values ('Salário',200000,current_date,'pix',$1,$2) returning category_id",
    [accountB, category],
  );
assert.equal((await income(null)).rows[0].category_id, null);
assert.equal((await income(salary)).rows[0].category_id, salary);
await assert.rejects(income(categoryB), { code: '23514' });
await assert.rejects(insert(accountB, null), { code: '23514' });
await assert.rejects(insert(accountB, salary), { code: '23514' });
await assert.rejects(income(categoryA), { code: '23503' });
await assert.rejects(
  db.query('update transactions set amount_cents=-1 where category_id is null'),
  { code: '23514' },
);
await assert.rejects(
  db.query("update categories set kind='despesa' where id=$1", [salary]),
  { code: '23514' },
);
const movement = (
  await db.query('select id from transactions where category_id is null')
).rows[0].id;
const editMovement = () =>
  db.query(
    "update transactions set amount_cents=-1234, category_id=$2, description='Internet' where id=$1 returning id",
    [movement, categoryB],
  );
const removeMovement = () =>
  db.query('delete from transactions where id=$1 returning id', [movement]);
await db.exec(`set request.jwt.claim.sub = '${a}'`);
assert.deepEqual((await editMovement()).rows, []);
assert.deepEqual((await removeMovement()).rows, []);
await db.exec(`set request.jwt.claim.sub = '${b}'`);
assert.deepEqual((await editMovement()).rows, [{ id: movement }]);
assert.deepEqual((await removeMovement()).rows, [{ id: movement }]);
assert.deepEqual((await removeMovement()).rows, []);
assert.equal(
  (await db.query('select id from transactions where category_id=$1', [salary]))
    .rows.length,
  1,
);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230000100_credit_cards.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from credit_cards'), { code: '42501' });
const addCard = (name, limit = 10000, closing = 31, due = 5) =>
  db.query(
    "insert into credit_cards(name,bank_name,limit_cents,closing_day,due_day) values ($1,'Banco',$2,$3,$4) returning user_id",
    [name, limit, closing, due],
  );
await db.exec(
  `reset role; set role authenticated; set request.jwt.claim.sub = '${a}'`,
);
assert.equal((await addCard('Principal')).rows[0].user_id, a);
await assert.rejects(addCard(' principal '), { code: '23505' });
await assert.rejects(addCard('Outro', 0), { code: '23514' });
await assert.rejects(addCard('Outro', 1, 32), { code: '23514' });
await assert.rejects(addCard('Outro', 1, 30, 0), { code: '23514' });
await db.exec(`set request.jwt.claim.sub = '${b}'`);
assert.deepEqual((await db.query('select * from credit_cards')).rows, []);
await assert.rejects(
  db.query(
    "insert into credit_cards(user_id,name,bank_name,limit_cents,closing_day,due_day) values ($1,'Outro','Banco',1,1,31)",
    [a],
  ),
  { code: '42501' },
);
assert.equal((await addCard('Principal')).rows[0].user_id, b);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230000200_manage_credit_cards.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec('set role authenticated');
const owned = (await db.query('select id, archived from credit_cards')).rows[0];
assert.equal(owned.archived, false);
const changeCard = (archived) =>
  db.query(
    'update credit_cards set archived=$1 where id=$2 returning archived',
    [archived, owned.id],
  );
const deleteCard = () =>
  db.query('delete from credit_cards where id=$1 returning id', [owned.id]);
await db.exec(`set request.jwt.claim.sub = '${a}'`);
assert.deepEqual((await changeCard(true)).rows, []);
assert.deepEqual((await deleteCard()).rows, []);
await db.exec(`set request.jwt.claim.sub = '${b}'`);
await assert.rejects(db.query('update credit_cards set user_id=$1', [a]), {
  code: '42501',
});
await db.exec(
  "update credit_cards set name='Reserva', bank_name='Banco B', limit_cents=12345, closing_day=20, due_day=28",
);
assert.equal(
  (await db.query('select name from credit_cards')).rows[0].name,
  'Reserva',
);
// Simula as futuras relações de compras e faturas.
for (const table of ['test_purchases', 'test_invoices']) {
  await db.exec(`reset role;
 create table ${table}(user_id uuid,card_id uuid,foreign key(user_id,card_id) references credit_cards(user_id,id) on delete restrict);
 insert into ${table} values ('${b}','${owned.id}');
 set role authenticated;`);
  await assert.rejects(deleteCard(), { code: '23001' });
  assert.deepEqual((await changeCard(true)).rows, [{ archived: true }]);
  await assert.rejects(deleteCard(), { code: '23001' });
  assert.deepEqual((await changeCard(false)).rows, [{ archived: false }]);
  await db.exec('reset role');
  assert.equal(
    (await db.query('select card_id from ' + table)).rows[0].card_id,
    owned.id,
  );
  await db.exec('drop table ' + table + '; set role authenticated');
}
assert.deepEqual((await deleteCard()).rows, [{ id: owned.id }]);
await db.close();
console.log('OK: categorias, permissões e isolamento entre usuários');
