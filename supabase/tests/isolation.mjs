// PostgreSQL local descartável. Nunca conecta a um servidor remoto.
import { PGlite } from '../../.expo/db-test/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { preparePurchase } from '../../src/features/cards/purchase.ts';
import {
  filterEntries,
  initialFilters,
} from '../../src/features/transactions/filters.ts';
import { schedule } from '../../src/features/cards/installments.ts';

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
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230000300_card_purchases.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from card_installments'), {
  code: '42501',
});
await db.exec('reset role; set role authenticated');
await addCard('Compras');
const cardId = (
  await db.query("select id from credit_cards where name='Compras'")
).rows[0].id;
const buy = (date, total, count, category = categoryB, closing = 31, due = 5) =>
  db.query(
    "insert into card_purchases(card_id,category_id,description,purchased_on,total_cents,installments,closing_day,due_day) values ($1,$2,'Teste',$3,$4,$5,$6,$7) returning id",
    [cardId, category, date, total, count, closing, due],
  );
const ledger = async (id) =>
  (
    await db.query(
      'select installment_no,amount_cents::bigint,closes_on::text,due_on::text from card_installments where purchase_id=$1 order by installment_no',
      [id],
    )
  ).rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }));
const before = (await db.query('select count(*) from transactions')).rows;
const first = (await buy('2027-12-31', 10000, 3)).rows[0].id;
const rows = await ledger(first);
assert.deepEqual(
  rows.map((r) => r.amount_cents),
  [3334, 3333, 3333],
);
assert.deepEqual(
  rows.map((r) => r.closes_on),
  ['2028-01-31', '2028-02-29', '2028-03-31'],
);
assert.equal(rows[0].due_on, '2028-02-05');
assert.deepEqual(
  rows,
  schedule({ closing_day: 31, due_day: 5 }, '2027-12-31', 10000, 3),
);
await assert.rejects(buy('2028-01-01', 1, 2), { code: '23514' });
await assert.rejects(buy('2028-01-01', 1, 1, salary), { code: '23514' });
await assert.rejects(buy('2028-01-01', 1, 1, categoryA), { code: '23514' });
await assert.rejects(
  db.query('delete from credit_cards where id=$1', [cardId]),
  { code: '23001' },
);
await db.exec('update credit_cards set archived=true');
await assert.rejects(buy('2028-01-01', 1, 1), { code: '23514' });
await db.exec(
  'update credit_cards set archived=false, closing_day=20,due_day=28',
);
await assert.rejects(buy('2028-01-01', 1, 1), { code: '23514' });
assert.deepEqual(await ledger(first), rows);
for (const [date, count] of [
  ['2028-02-19', 1],
  ['2028-02-20', 120],
  ['2028-02-21', 7],
]) {
  const id = (await buy(date, 5001, count, categoryB, 20, 28)).rows[0].id;
  const parts = await ledger(id);
  assert.equal(parts[0].due_on, count === 1 ? '2028-02-28' : '2028-03-28');
  assert.deepEqual(
    parts,
    schedule({ closing_day: 20, due_day: 28 }, date, 5001, count),
  );
  assert.equal(
    parts.reduce((sum, p) => sum + p.amount_cents, 0),
    5001,
  );
}
assert.deepEqual(
  (await db.query('select count(*) from transactions')).rows,
  before,
);
await db.exec(`set request.jwt.claim.sub = '${a}'`);
assert.deepEqual((await db.query('select * from card_purchases')).rows, []);
assert.deepEqual(await ledger(first), []);
await assert.rejects(buy('2028-01-01', 1, 1, categoryA, 20, 28), {
  code: '23514',
});
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230000400_credit_movements.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from movement_history'), {
  code: '42501',
});
await db.exec('reset role;set role authenticated');
assert.deepEqual(
  (
    await db.query(
      'select * from movement_history where installments is not null',
    )
  ).rows,
  [],
);
await db.exec(`set request.jwt.claim.sub = '${b}'`);
const historyCredit = await db.query(
  'select * from movement_history where id=$1',
  ['card-' + first],
);
assert.equal(historyCredit.rows.length, 1);
assert.equal(Number(historyCredit.rows[0].amount_cents), -10000);
assert.equal(historyCredit.rows[0].installments, 3);
const draft = {
  card: (await db.query('select * from credit_cards where id=$1', [cardId]))
    .rows[0],
  description: ' Livros ',
  total: 12500,
  date: '2028-04-10',
  count: 3,
  category: categoryB,
  person: 'Ana',
  notes: 'Presente',
};
assert.ok(preparePurchase({ ...draft, card: undefined }).error);
assert.ok(preparePurchase({ ...draft, count: 121 }).error);
const { record } = preparePurchase(draft);
// Este cenário reproduz o esquema anterior à migração de reembolsos.
assert.equal(record.reimbursement_cents, 0);
delete record.reimbursement_cents;
await db.query(
  `insert into card_purchases (${Object.keys(record).join(',')}) values (${Object.keys(
    record,
  )
    .map((_, i) => '$' + (i + 1))
    .join(',')})`,
  Object.values(record),
);
const combined = (
  await db.query('select *, occurred_on::text as day from movement_history')
).rows.map((row) => ({
  ...row,
  occurred_on: row.day,
  amount_cents: Number(row.amount_cents),
}));
const period = { from: '2028-04-01', to: '2028-04-30' };
const creditFilters = {
  ...initialFilters,
  type: 'expense',
  method: 'credito',
  category: categoryB,
  search: 'livros',
};
const creditResult = filterEntries(combined, creditFilters, period);
assert.equal(creditResult.matches.length, 1);
assert.equal(creditResult.expenses, 12500);
assert.equal(creditResult.matches[0].notes, 'Presente');
assert.equal(creditResult.matches[0].responsible, 'Ana');
assert.equal(creditResult.matches[0].card_name, 'Compras');
assert.equal(
  filterEntries(combined, { ...creditFilters, account: accountB }, period)
    .expenses,
  0,
);
assert.equal(combined.length, Number(before[0].count) + 5);
assert.deepEqual(
  (await db.query('select count(*) from transactions')).rows,
  before,
);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230143123_manage_card_purchases.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec(`set role authenticated; set request.jwt.claim.sub = '${a}'`);
const updatePurchase = () =>
  db.query(
    "update card_purchases set description='Alterada', installments=2, total_cents=999, purchased_on='2028-01-01',notes='ok' where id=$1 and revision=1 returning id",
    [first],
  );
const removePurchase = (rev) =>
  db.query(
    'delete from card_purchases where id=$1 and revision=$2 returning id',
    [first, rev],
  );
assert.deepEqual((await updatePurchase()).rows, []);
assert.deepEqual((await removePurchase(1)).rows, []);
await db.exec(`set request.jwt.claim.sub = '${b}'`);
assert.deepEqual((await updatePurchase()).rows, [{ id: first }]);
assert.deepEqual((await updatePurchase()).rows, []);
assert.deepEqual((await removePurchase(1)).rows, []);
assert.deepEqual(
  await ledger(first),
  schedule({ closing_day: 31, due_day: 5 }, '2028-01-01', 999, 2),
);
const movementForPurchase = () =>
  db.query(
    'select description,notes,amount_cents::int from movement_history where id=$1',
    ['card-' + first],
  );
assert.deepEqual((await movementForPurchase()).rows, [
  { description: 'Alterada', notes: 'ok', amount_cents: -999 },
]);
await assert.rejects(
  db.query('update card_purchases set category_id=$1 where id=$2', [
    salary,
    first,
  ]),
  { code: '23514' },
);
await assert.rejects(db.query('update card_purchases set user_id=$1', [a]), {
  code: '42501',
});
await addCard('Destino', 100000, 15, 25);
const moveCard = () =>
  db.query(
    "update card_purchases set card_id=(select id from credit_cards where name='Destino'),closing_day=15,due_day=25 where id=$1",
    [first],
  );
await db.exec("update credit_cards set archived=true where name='Destino'");
await assert.rejects(moveCard(), { code: '23514' });
await db.exec("update credit_cards set archived=false where name='Destino'");
await moveCard();
assert.deepEqual(
  await ledger(first),
  schedule({ closing_day: 15, due_day: 25 }, '2028-01-01', 999, 2),
);
assert.deepEqual((await removePurchase(3)).rows, [{ id: first }]);
assert.deepEqual(await ledger(first), []);
assert.deepEqual((await movementForPurchase()).rows, []);
assert.deepEqual(
  (await db.query('select count(*) from transactions')).rows,
  before,
);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230143816_card_limits.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from card_limits'), { code: '42501' });
await db.exec('reset role;set role authenticated');
const limits = async () =>
  (
    await db.query(
      "select used_cents::int,available_cents::int,current_cents::int,next_cents::int from card_limits where name='Destino'",
    )
  ).rows[0];
assert.equal((await limits()).used_cents, 0);
const charge = async (total, count) =>
  (
    await db.query(
      "insert into card_purchases(card_id,category_id,description,responsible,purchased_on,total_cents,installments,closing_day,due_day) select id,$1,'Viagem','Ana',(now() at time zone 'America/Sao_Paulo')::date,$2,$3,15,25 from credit_cards where name='Destino' returning id",
      [categoryB, total, count],
    )
  ).rows[0].id;
const trip = await charge(120000, 12);
assert.deepEqual(await limits(), {
  used_cents: 120000,
  available_cents: -20000,
  current_cents: 10000,
  next_cents: 10000,
});
await db.query('update card_purchases set total_cents=96000 where id=$1', [
  trip,
]);
assert.equal((await limits()).available_cents, 4000);
const temporary = await charge(3000, 1);
assert.equal((await limits()).available_cents, 1000);
await db.query(
  'update card_purchases set card_id=$1,closing_day=20,due_day=28 where id=$2',
  [cardId, temporary],
);
assert.equal((await limits()).available_cents, 4000);
await db.query(
  "update card_purchases set card_id=(select id from credit_cards where name='Destino'),closing_day=15,due_day=25 where id=$1",
  [temporary],
);
assert.equal((await limits()).available_cents, 1000);
await db.query('delete from card_purchases where id=$1', [temporary]);
assert.equal((await limits()).available_cents, 4000);
await charge(2000, 1);
const pay = (amount) =>
  db.query(
    'insert into invoice_payments(user_id,card_id,closes_on,due_on,amount_cents) select user_id,card_id,closes_on,due_on,$2 from card_installments where purchase_id=$1 and installment_no=1',
    [trip, amount],
  );
await assert.rejects(pay(100), { code: '42501' });
await db.exec('reset role');
await pay(3000);
await db.exec('set role authenticated');
assert.deepEqual(await limits(), {
  used_cents: 95000,
  available_cents: 5000,
  current_cents: 7000,
  next_cents: 8000,
});
await db.exec('reset role');
await pay(7000);
await db.exec('set role authenticated');
assert.deepEqual(await limits(), {
  used_cents: 88000,
  available_cents: 12000,
  current_cents: 0,
  next_cents: 8000,
});
await db.exec(`set request.jwt.claim.sub = '${a}'`);
assert.equal(await limits(), undefined);
assert.deepEqual((await db.query('select * from invoice_payments')).rows, []);
assert.deepEqual(
  (await db.query('select * from card_invoice_balances')).rows,
  [],
);
await db.exec('reset role; delete from invoice_payments');
await db.exec(
  await readFile(
    new URL('../migrations/20261230144959_pay_invoices.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from account_balances'), {
  code: '42501',
});
await db.exec(
  `reset role; set role authenticated; set request.jwt.claim.sub='${b}'`,
);
const cycle = (await ledger(trip))[0];
const destination = (
  await db.query("select id from credit_cards where name='Destino'")
).rows[0].id;
const payment = (
  amount,
  expected = 10000,
  account = accountB,
  date = '2025-01-01',
) =>
  db.query(
    'insert into invoice_payments(card_id,closes_on,due_on,account_id,paid_on,amount_cents,expected_cents) values ($1,$2,$3,$4,$5,$6,$7) returning id',
    [
      destination,
      cycle.closes_on,
      cycle.due_on,
      account,
      date,
      amount,
      expected,
    ],
  );
const bank = async () =>
  Number(
    (
      await db.query('select balance_cents from account_balances where id=$1', [
        accountB,
      ])
    ).rows[0].balance_cents,
  );
const initialBank = await bank();
const expensesBefore = (await db.query('select count(*) from movement_history'))
  .rows;
await assert.rejects(payment(0), { code: '23514' });
await assert.rejects(payment(10001), { code: '23514' });
await assert.rejects(payment(10, 10000, accountA), { code: '23503' });
await assert.rejects(payment(10, 10000, accountB, '2999-01-01'), {
  code: '23514',
});
await payment(3000);
assert.equal(await bank(), initialBank - 3000);
assert.equal((await limits()).current_cents, 7000);
await assert.rejects(payment(3000), { code: '23514' });
await assert.rejects(
  db.query('delete from card_purchases where id=$1', [trip]),
  { code: '23514' },
);
await assert.rejects(
  db.query('update card_purchases set total_cents=99999 where id=$1', [trip]),
  { code: '23514' },
);
await db.query(
  "update card_purchases set description='Viagem alterada' where id=$1",
  [trip],
);
await payment(7000, 7000);
assert.equal(await bank(), initialBank - 10000);
assert.equal((await limits()).available_cents, 12000);
await assert.rejects(payment(1, 0), { code: '23514' });
assert.deepEqual(
  (await db.query('select count(*) from movement_history')).rows,
  expensesBefore,
);
await db.exec(`set request.jwt.claim.sub='${a}'`);
await assert.rejects(payment(10, 10000, accountA), { code: '23514' });
assert.deepEqual((await db.query('select * from invoice_items')).rows, []);
assert.deepEqual((await db.query('select * from invoice_payments')).rows, []);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230182110_link_bills.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec(`set role authenticated;set request.jwt.claim.sub='${b}'`);
const recurringBill = (
  await db.query(
    "insert into bills(name,amount_cents,due_on,recurrence,anchor_day,category_id,account_id,payment_method) values('Energia',10000,'2024-01-31','variable',31,$1,$2,'pix') returning id",
    [categoryB, accountB],
  )
).rows[0].id;
const settleBank = () =>
  db.query(
    "insert into transactions(description,account_id,category_id,occurred_on,amount_cents,payment_method,bill_id) values('Energia',$1,$2,current_date,-11500,'pix',$3) returning id",
    [accountB, categoryB, recurringBill],
  );
const bankBefore = await bank();
const txId = (await settleBank()).rows[0].id;
assert.equal(await bank(), bankBefore - 11500);
await assert.rejects(settleBank(), { code: '23505' });
await db.exec(
  "select ensure_bill_month('2024-03-01'); select ensure_bill_month('2024-03-01')",
);
const series = async () =>
  (
    await db.query(
      "select due_on::text,amount_cents::int,paid_cents::int from bills where name='Energia' order by due_on",
    )
  ).rows;
assert.deepEqual(await series(), [
  { due_on: '2024-01-31', amount_cents: 10000, paid_cents: 11500 },
  { due_on: '2024-02-29', amount_cents: 10000, paid_cents: null },
  { due_on: '2024-03-31', amount_cents: 10000, paid_cents: null },
]);
await db.query('update transactions set amount_cents=-9000 where id=$1', [
  txId,
]);
assert.equal((await series())[0].paid_cents, 9000);
const settleCard = () =>
  db.query(
    "insert into card_purchases(card_id,category_id,description,purchased_on,total_cents,installments,closing_day,due_day,bill_id) values ($1,$2,'Energia','2024-01-15',12000,1,15,25,$3) returning id",
    [destination, categoryB, recurringBill],
  );
await assert.rejects(settleCard(), { code: '23514' });
await db.query('delete from transactions where id=$1', [txId]);
assert.equal((await series())[0].paid_cents, null);
const availableBefore = (await limits()).available_cents;
const chargeId = (await settleCard()).rows[0].id;
assert.equal((await limits()).available_cents, availableBefore - 12000);
assert.equal(await bank(), bankBefore);
assert.equal((await series())[0].paid_cents, 12000);
assert.equal((await ledger(chargeId)).length, 1);
await assert.rejects(settleBank(), { code: '23514' });
await db.query('delete from card_purchases where id=$1', [chargeId]);
assert.equal((await series())[0].paid_cents, null);
assert.equal((await limits()).available_cents, availableBefore);
await db.exec(`set request.jwt.claim.sub='${a}'`);
await assert.rejects(
  db.query(
    "insert into transactions(description,account_id,category_id,occurred_on,amount_cents,payment_method,bill_id) values('Outra',$1,$2,current_date,-100,'pix',$3)",
    [accountA, categoryA, recurringBill],
  ),
  { code: '23503' },
);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230183557_card_reimbursements.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from reimbursement_balances'), {
  code: '42501',
});
await db.exec(
  `reset role;set role authenticated;set request.jwt.claim.sub='${b}'`,
);
assert.deepEqual(
  (await db.query('select * from reimbursement_balances')).rows,
  [],
);
assert.ok(preparePurchase({ ...draft, person: '', reimbursement: 100 }).error);
assert.ok(preparePurchase({ ...draft, reimbursement: 12501 }).error);
assert.ok(preparePurchase({ ...draft, reimbursement: null }).error);
const shared = preparePurchase({
  ...draft,
  date: '2025-03-05',
  reimbursement: 8000,
}).record;
const sharedId = (
  await db.query(
    `insert into card_purchases (${Object.keys(shared).join(',')}) values (${Object.keys(
      shared,
    )
      .map((_, i) => '$' + (i + 1))
      .join(',')}) returning id`,
    Object.values(shared),
  )
).rows[0].id;
const pendingShare = async () =>
  Number(
    (
      await db.query(
        'select pending_cents from reimbursement_balances where id=$1',
        [sharedId],
      )
    ).rows[0].pending_cents,
  );
const receive = (
  amount,
  expected = 0,
  account = accountB,
  date = '2025-03-10',
) =>
  db.query(
    'insert into card_reimbursements(purchase_id,account_id,received_on,amount_cents,expected_received,purchase_revision) values($1,$2,$3,$4,$5,1) returning id',
    [sharedId, account, date, amount, expected],
  );
const beforeReimbursement = await bank();
const creditLimit = async () =>
  Number(
    (
      await db.query('select available_cents from card_limits where id=$1', [
        cardId,
      ])
    ).rows[0].available_cents,
  );
const originalLimit = await creditLimit();
assert.equal(await pendingShare(), 8000);
await assert.rejects(receive(100, 0, accountA), { code: '23503' });
await assert.rejects(receive(100, 0, accountB, '2025-03-04'), {
  code: '23514',
});
await assert.rejects(receive(100, 0, accountB, '2999-03-04'), {
  code: '23514',
});
await assert.rejects(receive(0), { code: '23514' });
const receiptId = (await receive(3000)).rows[0].id;
assert.equal(await pendingShare(), 5000);
assert.equal(await bank(), beforeReimbursement + 3000);
await assert.rejects(receive(3000), { code: '23514' });
await assert.rejects(receive(5001, 3000), { code: '23514' });
await assert.rejects(
  db.query('update card_purchases set reimbursement_cents=100 where id=$1', [
    sharedId,
  ]),
  { code: '23514' },
);
await assert.rejects(
  db.query('delete from card_purchases where id=$1', [sharedId]),
  { code: '23001' },
);
await receive(5000, 3000);
assert.equal(await pendingShare(), 0);
assert.equal(await bank(), beforeReimbursement + 8000);
assert.equal(await creditLimit(), originalLimit);
const personal = (
  await db.query(
    'select id,amount_cents::int,reimbursement_cents::int from movement_history where id=$1',
    ['card-' + sharedId],
  )
).rows;
assert.equal(
  filterEntries(personal, initialFilters, { from: '', to: '' }).expenses,
  4500,
);
await db.exec(`set request.jwt.claim.sub='${a}'`);
assert.deepEqual(
  (await db.query('select * from reimbursement_balances')).rows,
  [],
);
assert.deepEqual(
  (await db.query('select * from card_reimbursements')).rows,
  [],
);
await assert.rejects(receive(10, 0, accountA), { code: '23514' });
assert.equal(
  (await db.query('delete from card_reimbursements')).affectedRows,
  0,
);
await db.exec(`set request.jwt.claim.sub='${b}'`);
await db.query('delete from card_reimbursements where id=$1', [receiptId]);
assert.equal(await pendingShare(), 3000);
assert.equal(await bank(), beforeReimbursement + 5000);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230184756_monthly_budgets.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from monthly_budgets'), {
  code: '42501',
});
await db.exec(
  `reset role;set role authenticated;set request.jwt.claim.sub='${b}'`,
);
const salaryId = (
  await db.query(
    "insert into transactions(description,amount_cents,occurred_on,payment_method,account_id) values ('Salário líquido',200000,'2027-03-01','pix',$1) returning id",
    [accountB],
  )
).rows[0].id;
const budgetRules = [
  { name: 'Contas', mode: 'fixed', value: 80000, categories: [categoryB] },
  { name: 'Reserva', mode: 'percent', value: 2500, categories: [] },
];
const saveBudget = (ids, rules, month = '2027-03-01') =>
  db.query(
    'insert into monthly_budgets(month_start,income_ids,rules) values($1,$2,$3) returning revision',
    [month, ids, JSON.stringify(rules)],
  );
const bankAtPlan = await bank();
const historyAtPlan = (await db.query('select count(*) from movement_history'))
  .rows;
await assert.rejects(saveBudget([salaryId, salaryId], budgetRules), {
  code: '23514',
});
await assert.rejects(saveBudget([salaryId], budgetRules, '2027-04-01'), {
  code: '23514',
});
for (const extra of [
  { value: 160000, mode: 'fixed' },
  { categories: [categoryB] },
  { categories: [categoryA] },
  { categories: [salary] },
  { value: 0 },
  { value: 10001 },
  { name: 'CONTAS' },
]) {
  await assert.rejects(
    saveBudget([salaryId], [budgetRules[0], { ...budgetRules[1], ...extra }]),
    { code: '23514' },
  );
}
await saveBudget([salaryId], budgetRules);
await assert.rejects(saveBudget([salaryId], budgetRules), { code: '23505' });
const updateBudget = () =>
  db.query(
    'update monthly_budgets set rules=$1 where revision=1 returning revision',
    [JSON.stringify([budgetRules[0]])],
  );
assert.equal(Number((await updateBudget()).rows[0].revision), 2);
assert.equal((await updateBudget()).rows.length, 0);
assert.equal(await bank(), bankAtPlan);
assert.deepEqual(
  (await db.query('select count(*) from movement_history')).rows,
  historyAtPlan,
);
await db.exec(`set request.jwt.claim.sub='${a}'`);
assert.deepEqual((await db.query('select * from monthly_budgets')).rows, []);
assert.equal(
  (await db.query('update monthly_budgets set rules=rules')).affectedRows,
  0,
);
await assert.rejects(saveBudget([salaryId], budgetRules), { code: '23514' });
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL(
      '../migrations/20261230191000_financial_goals.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
await db.exec('set role anon');
for (const table of ['financial_goals', 'goal_contributions']) {
  await assert.rejects(db.query('select * from ' + table), { code: '42501' });
}
await db.exec(`set role authenticated; set request.jwt.claim.sub='${b}'`);
const goalId = (
  await db.query(
    "insert into financial_goals(name,target_cents,initial_cents) values ('Viagem',185000,50000) returning id",
  )
).rows[0].id;
const contribute = (amount) =>
  db.query(
    'insert into goal_contributions(goal_id,amount_cents,contributed_on) values ($1,$2,current_date) returning id',
    [goalId, amount],
  );
await assert.rejects(contribute(0), { code: '23514' });
await contribute(35000);
assert.equal(
  (await db.query('update goal_contributions set amount_cents=42500'))
    .affectedRows,
  1,
);
assert.equal(
  (await db.query('update financial_goals set deadline=current_date'))
    .affectedRows,
  1,
);
await assert.rejects(db.query('update financial_goals set target_cents=0'), {
  code: '23514',
});
await assert.rejects(
  db.query('update goal_contributions set contributed_on=current_date+1'),
  { code: '23514' },
);
assert.equal(await bank(), bankAtPlan);
assert.deepEqual(
  (await db.query('select count(*) from movement_history')).rows,
  historyAtPlan,
);
await db.exec(`set request.jwt.claim.sub='${a}'`);
await assert.rejects(contribute(1000), { code: '23503' });
assert.equal(
  (await db.query('update goal_contributions set amount_cents=1')).affectedRows,
  0,
);
for (const table of ['financial_goals', 'goal_contributions']) {
  assert.deepEqual((await db.query('select * from ' + table)).rows, []);
}
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230193000_goal_transfers.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec(`set role authenticated; set request.jwt.claim.sub='${b}'`);
const transfer = async (amount, withdrawal = false, account = accountB) =>
  (
    await db.query(
      'insert into goal_contributions(goal_id,amount_cents,contributed_on,account_id,withdrawal) values ($1,$2,current_date,$3,$4) returning id',
      [goalId, amount, account, withdrawal],
    )
  ).rows[0].id;
const erase = (id) =>
  db.query('delete from goal_contributions where id=$1', [id]);
assert.equal(await bank(), bankAtPlan);
await assert.rejects(contribute(123), { code: '23514' });
await assert.rejects(transfer(10, false, accountA), { code: '23503' });
const deposit = await transfer(50000);
assert.equal(await bank(), bankAtPlan - 50000);
const redemption = await transfer(100000, true);
assert.equal(await bank(), bankAtPlan + 50000);
const transfers = await db.query(
  "select amount_cents from movement_history where id like 'goal-%' order by amount_cents",
);
assert.deepEqual(
  transfers.rows.map((x) => Number(x.amount_cents)),
  [-50000, 100000],
);
await assert.rejects(erase(deposit), { message: 'goal_insufficient' });
await assert.rejects(transfer(42501, true), { message: 'goal_insufficient' });
await assert.rejects(db.query('update financial_goals set removed=true'), {
  message: 'goal_not_empty',
});
await db.exec("update financial_goals set archived=true,description='Reserva'");
await assert.rejects(transfer(10), { message: 'goal_inactive' });
await db.exec('update financial_goals set archived=false');
await erase(redemption);
await db.query('update goal_contributions set amount_cents=35000 where id=$1', [
  deposit,
]);
assert.equal(await bank(), bankAtPlan - 35000);
await erase(deposit);
assert.equal(await bank(), bankAtPlan);
await transfer(92500, true);
await db.exec('update financial_goals set removed=true');
assert.equal(await bank(), bankAtPlan + 92500);
await db.exec(`set request.jwt.claim.sub='${a}'`);
assert.deepEqual(
  (await db.query("select * from movement_history where id like 'goal-%'"))
    .rows,
  [],
);
await db.exec('reset role');
await db.exec(
  await readFile(
    new URL('../migrations/20261230200000_personal_debts.sql', import.meta.url),
    'utf8',
  ),
);
await db.exec('set role anon');
await assert.rejects(db.query('select * from debt_cashflows'), {
  code: '42501',
});
await db.exec('set role authenticated');
await db.exec("set request.jwt.claim.sub='" + b + "'");
const priorBank = await bank();
assert.equal(priorBank, bankAtPlan + 92500);
const newDebt = async (receivable, prior = 0, account = null) =>
  (
    await db.query(
      "insert into personal_debts(person,receivable,total_cents,prior_cents,opening_account,opened_on) values ('Ana',$1,50000,$2,$3,case when $3::uuid is null then null else current_date end) returning id",
      [receivable, prior, account],
    )
  ).rows[0].id;
const settle = async (id, amount, account = accountB) =>
  (
    await db.query(
      'insert into debt_payments(debt_id,amount_cents,account_id,paid_on) values ($1,$2,$3,current_date) returning id',
      [id, amount, account],
    )
  ).rows[0].id;
const oldDebt = await newDebt(false, 20000);
assert.equal(await bank(), priorBank);
await assert.rejects(settle(oldDebt, 5000, accountA), { code: '23503' });
const firstPayment = await settle(oldDebt, 10000);
assert.equal(await bank(), priorBank - 10000);
await assert.rejects(settle(oldDebt, 20001), { message: 'overpaid' });
await assert.rejects(db.query('update personal_debts set total_cents=25000'), {
  message: 'overpaid',
});
await assert.rejects(
  db.query('delete from personal_debts where id=$1', [oldDebt]),
  { code: '23503' },
);
await db.query('delete from debt_payments where id=$1', [firstPayment]);
assert.equal(await bank(), priorBank);
await settle(oldDebt, 30000);
const lent = await newDebt(true, 0, accountB);
assert.equal(await bank(), priorBank - 80000);
await assert.rejects(
  db.query('update personal_debts set total_cents=90000 where id=$1', [lent]),
  { message: 'opening_locked' },
);
await assert.rejects(
  db.query(
    'insert into debt_payments(debt_id,amount_cents,account_id,paid_on) values ($1,1000,$2,current_date-1)',
    [lent, accountB],
  ),
  { message: 'before_opening' },
);
await settle(lent, 15000);
assert.equal(await bank(), priorBank - 65000);
await settle(lent, 35000);
const borrowed = await newDebt(false, 0, accountB);
assert.equal(await bank(), priorBank + 20000);
await settle(borrowed, 50000);
assert.equal(await bank(), priorBank - 30000);
assert.deepEqual(
  (
    await db.query(
      "select amount_cents from movement_history where id like 'debt-%' order by amount_cents",
    )
  ).rows.map((r) => Number(r.amount_cents)),
  [-50000, -50000, -30000, 15000, 35000, 50000],
);
await db.exec("set request.jwt.claim.sub='" + a + "'");
await assert.rejects(settle(lent, 50, accountA), { code: '23503' });
assert.deepEqual((await db.query('select * from personal_debts')).rows, []);
assert.deepEqual(
  (await db.query("select * from movement_history where id like 'debt-%'"))
    .rows,
  [],
);
assert.equal((await db.query('delete from debt_payments')).affectedRows, 0);
await db.close();
console.log('OK: categorias, permissões e isolamento entre usuários');
