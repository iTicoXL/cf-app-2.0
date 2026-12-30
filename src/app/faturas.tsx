import { Link, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useCallback, useState, useEffect } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { supabase } from '../services/supabase';
import { displayDate, dueDates } from '../features/bills/dates';
import { formatCents, parseCents } from '../utils/money';

type Invoice = {
  closes_on: string;
  due_on: string;
  billed_cents: number;
  paid_cents: number;
  outstanding_cents: number;
};
type Account = { id: string; name: string; balance_cents: number };
type Item = {
  purchase_id: string;
  description: string;
  purchased_on: string;
  amount_cents: number;
  installment_no: number;
  installments: number;
  responsible: string | null;
};
type Payment = {
  id: string;
  paid_on: string;
  amount_cents: number;
  accounts: { name: string };
};
const keyOf = (i: Invoice) => i.closes_on + '_' + i.due_on;
function today() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)?.value)
    .join('-');
}
function status(i: Invoice) {
  if (!i.outstanding_cents) return 'Paga';
  const day = today();
  const phase =
    day > i.due_on
      ? 'Vencida'
      : day === i.due_on
        ? 'Vence hoje'
        : day >= i.closes_on
          ? 'Fechada'
          : 'Aberta';
  return i.paid_cents ? phase + ' · Parcialmente paga' : phase;
}
function Button({
  label,
  run,
  primary = false,
  disabled = false,
}: {
  label: string;
  run: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={run}
      style={[
        s.button,
        primary && { backgroundColor: theme.accent },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[s.link, primary && { color: theme.background }]}>
        {label}
      </Text>
    </Pressable>
  );
}
function Summary({ i }: { i: Invoice }) {
  return (
    <>
      <Text
        style={[
          s.label,
          {
            color: !i.outstanding_cents
              ? '#72DEBC'
              : i.due_on < today()
                ? '#FFADA9'
                : theme.accent,
          },
        ]}
      >
        {status(i)}
      </Text>
      <Text style={s.title}>Vencimento · {displayDate(i.due_on)}</Text>
      <Text style={s.info}>Fechamento · {displayDate(i.closes_on)}</Text>
      <Text style={s.info}>
        Total {formatCents(i.billed_cents)} · Pago {formatCents(i.paid_cents)}
      </Text>
      <Text style={s.title}>Restante {formatCents(i.outstanding_cents)}</Text>
    </>
  );
}

export default function Invoices() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const valid =
    !!supabase &&
    typeof id === 'string' &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
  const [data, setData] = useState<{
    name: string;
    invoices: Invoice[];
    accounts: Account[];
    available: number;
  }>();
  const [error, setError] = useState(false);
  const [selected, select] = useState('');
  const [paid, setPaid] = useState(false);
  const [notice, setNotice] = useState('');
  const [attempt, retry] = useState(0);
  const refresh = useCallback(() => {
    setData(undefined);
    setError(false);
    retry((n) => n + 1);
  }, []);
  useFocusEffect(
    useCallback(() => {
      retry((n) => n + 1);
    }, []),
  );
  useEffect(() => {
    if (!attempt || !valid) return;
    const client = supabase;
    const ctrl = new AbortController();
    async function load() {
      if (!client) return;
      const [card, bills, accounts] = await Promise.all([
        client
          .from('card_limits')
          .select('name,available_cents')
          .eq('id', id)
          .abortSignal(ctrl.signal)
          .single(),
        client
          .from('card_invoice_balances')
          .select('closes_on,due_on,billed_cents,paid_cents,outstanding_cents')
          .eq('card_id', id)
          .order('due_on')
          .order('closes_on')
          .abortSignal(ctrl.signal)
          .returns<Invoice[]>(),
        client
          .from('account_balances')
          .select('id,name,balance_cents')
          .order('name')
          .abortSignal(ctrl.signal)
          .returns<Account[]>(),
      ]);
      if (ctrl.signal.aborted) return;
      if (!card.data || !bills.data || !accounts.data) {
        setError(true);
        return;
      }
      setError(false);
      setData({
        name: card.data.name,
        available: card.data.available_cents,
        invoices: bills.data,
        accounts: accounts.data,
      });
    }
    void load();
    return () => ctrl.abort();
  }, [id, attempt, valid]);
  const current = data?.invoices.find((i) => keyOf(i) === selected);
  const list =
    data?.invoices.filter((i) => (i.outstanding_cents === 0) === paid) ?? [];
  if (paid) list.reverse();
  if (!valid)
    return (
      <Screen title="Faturas">
        <Link href="/cartoes" style={s.link}>
          Escolher cartão
        </Link>
      </Screen>
    );
  return (
    <Screen title={data?.name ?? 'Faturas'}>
      <View style={s.gap}>
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={{ color: '#72DEBC' }}>
            {notice}
          </Text>
        )}
        {error ? (
          <Button label="Falha ao carregar. Tentar novamente" run={refresh} />
        ) : !data ? (
          <Text style={s.info}>Carregando…</Text>
        ) : (
          <>
            <Text style={s.info}>
              Limite disponível · {formatCents(data.available)}
            </Text>
            {current ? (
              <Detail
                key={selected}
                id={id}
                invoice={current}
                accounts={data.accounts}
                back={() => {
                  select('');
                  setNotice('');
                }}
                refresh={refresh}
                saved={(amount) => {
                  setNotice(
                    'Pagamento de ' + formatCents(amount) + ' registrado.',
                  );
                  setPaid(amount === current.outstanding_cents);
                  refresh();
                }}
              />
            ) : (
              <>
                <View style={s.row}>
                  {[false, true].map((flag) => (
                    <Button
                      key={String(flag)}
                      label={flag ? 'Pagas' : 'Em aberto'}
                      primary={paid === flag}
                      run={() => {
                        setPaid(flag);
                        setNotice('');
                      }}
                    />
                  ))}
                </View>
                {!list.length && (
                  <Text style={s.info}>
                    {paid
                      ? 'Nenhuma fatura paga.'
                      : 'Nenhuma fatura em aberto.'}
                  </Text>
                )}
                {list.map((i) => (
                  <View style={s.panel} key={keyOf(i)}>
                    <Summary i={i} />
                    <Button
                      label={paid ? 'Ver detalhes' : 'Detalhes e pagamento'}
                      run={() => {
                        select(keyOf(i));
                        setNotice('');
                      }}
                    />
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function Detail({
  id,
  invoice: i,
  accounts,
  back,
  refresh,
  saved,
}: {
  id: string;
  invoice: Invoice;
  accounts: Account[];
  back: () => void;
  refresh: () => void;
  saved: (amount: number) => void;
}) {
  const [detail, setDetail] = useState<{
    items: Item[];
    payments: Payment[];
  }>();
  const [failed, setFailed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accountId, choose] = useState('');
  const full = String(i.outstanding_cents)
    .padStart(3, '0')
    .replace(/(..)$/, ',$1');
  const [value, setValue] = useState(full);
  const [date, setDate] = useState(() => displayDate(today()));
  const amount = parseCents(value);
  const account = accounts.find((a) => a.id === accountId);
  const iso = dueDates(date, 1)[0];
  useFocusEffect(
    useCallback(() => {
      if (!supabase) return;
      const ctrl = new AbortController();
      const match = { card_id: id, closes_on: i.closes_on, due_on: i.due_on };
      Promise.all([
        supabase
          .from('invoice_items')
          .select(
            'purchase_id,description,purchased_on,amount_cents,installment_no,installments,responsible',
          )
          .match(match)
          .order('purchased_on')
          .abortSignal(ctrl.signal)
          .returns<Item[]>(),
        supabase
          .from('invoice_payments')
          .select('id,paid_on,amount_cents,accounts(name)')
          .match(match)
          .order('paid_on', { ascending: false })
          .abortSignal(ctrl.signal)
          .returns<Payment[]>(),
      ]).then(([items, payments]) => {
        if (ctrl.signal.aborted) return;
        if (
          !items.data ||
          !payments.data ||
          items.data.reduce((n, p) => n + p.amount_cents, 0) !==
            i.billed_cents ||
          payments.data.reduce((n, p) => n + p.amount_cents, 0) !== i.paid_cents
        ) {
          setFailed(true);
          return;
        }
        setFailed(false);
        setDetail({ items: items.data, payments: payments.data });
      });
      return () => ctrl.abort();
    }, [id, i]),
  );
  async function submit() {
    if (
      !supabase ||
      busy ||
      !account ||
      !amount ||
      amount < 1 ||
      amount > i.outstanding_cents ||
      !iso ||
      iso > today()
    )
      return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('invoice_payments')
        .insert({
          card_id: id,
          closes_on: i.closes_on,
          due_on: i.due_on,
          amount_cents: amount,
          expected_cents: i.outstanding_cents,
          account_id: account.id,
          paid_on: iso,
        })
        .select('id')
        .single();
      if (error) throw error;
      saved(amount);
    } catch {
      setError(
        'O pagamento não foi confirmado. Atualize e confira o histórico antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button disabled={busy} label="Voltar às faturas" run={back} />
      <View style={s.panel}>
        <Summary i={i} />
      </View>
      {failed ? (
        <Button
          label="Dados indisponíveis ou alterados. Atualizar"
          run={refresh}
        />
      ) : !detail ? (
        <Text style={s.info}>Carregando detalhes…</Text>
      ) : (
        <>
          {i.outstanding_cents > 0 &&
            (!paying ? (
              <Button
                label="Registrar pagamento"
                primary
                run={() => setPaying(true)}
              />
            ) : (
              <View style={s.panel}>
                <Text style={s.title}>Pagamento da fatura</Text>
                <Text style={s.info}>
                  Registre apenas valores já pagos. O app não transfere dinheiro
                  ao banco.
                </Text>
                <Text style={s.label}>Conta de origem</Text>
                {!accounts.length && (
                  <Link href="/contas-bancarias" style={s.link}>
                    Cadastrar conta bancária
                  </Link>
                )}
                {accounts.map((a) => (
                  <Pressable
                    key={a.id}
                    disabled={busy}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: accountId === a.id }}
                    onPress={() => choose(a.id)}
                    style={[
                      s.button,
                      a.id === accountId && {
                        borderColor: theme.accent,
                        backgroundColor: theme.background,
                      },
                    ]}
                  >
                    <Text style={s.label}>
                      {a.name} · {formatCents(a.balance_cents)}
                    </Text>
                  </Pressable>
                ))}
                <Text style={s.label}>Valor pago (R$)</Text>
                <TextInput
                  style={s.input}
                  accessibilityLabel="Valor pago"
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  editable={!busy}
                  value={value}
                  onChangeText={setValue}
                />
                <Button
                  label="Usar saldo total da fatura"
                  disabled={busy}
                  run={() => setValue(full)}
                />
                <Text style={s.label}>Data do pagamento</Text>
                <TextInput
                  style={s.input}
                  accessibilityLabel="Data do pagamento"
                  keyboardType="number-pad"
                  selectTextOnFocus
                  editable={!busy}
                  value={date}
                  onChangeText={(v) =>
                    setDate(
                      v
                        .replace(/\D/g, '')
                        .slice(0, 8)
                        .replace(/^(\d{2})(\d)/, '$1/$2')
                        .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2'),
                    )
                  }
                />
                {!iso || iso > today() ? (
                  <Text style={s.error}>Informe uma data válida até hoje.</Text>
                ) : !amount || amount < 1 || amount > i.outstanding_cents ? (
                  <Text style={s.error}>
                    Informe um valor positivo até{' '}
                    {formatCents(i.outstanding_cents)}.
                  </Text>
                ) : (
                  <>
                    <Text style={s.info}>
                      Restará na fatura ·{' '}
                      {formatCents(i.outstanding_cents - amount)}
                    </Text>
                    <Text style={s.info}>
                      Limite liberado · {formatCents(amount)}
                    </Text>
                    {account ? (
                      <Text
                        style={
                          account.balance_cents < amount ? s.error : s.info
                        }
                      >
                        Saldo da conta após pagamento ·{' '}
                        {formatCents(account.balance_cents - amount)}
                      </Text>
                    ) : (
                      <Text style={s.info}>
                        Escolha uma conta para confirmar.
                      </Text>
                    )}
                    {account && !error && (
                      <Button
                        primary
                        disabled={busy}
                        label={
                          busy
                            ? 'Registrando…'
                            : 'Confirmar ' +
                              (amount === i.outstanding_cents
                                ? 'quitação'
                                : 'pagamento parcial') +
                              ' de ' +
                              formatCents(amount)
                        }
                        run={submit}
                      />
                    )}
                  </>
                )}
                {!!error && (
                  <>
                    <Text accessibilityRole="alert" style={s.error}>
                      {error}
                    </Text>
                    <Button label="Atualizar fatura" run={refresh} />
                  </>
                )}
                <Button
                  label="Cancelar"
                  disabled={busy}
                  run={() => setPaying(false)}
                />
              </View>
            ))}
          <Text style={s.title}>Pagamentos</Text>
          {!detail.payments.length && (
            <Text style={s.info}>Nenhum pagamento registrado.</Text>
          )}
          {detail.payments.map((p) => (
            <Text key={p.id} style={s.info}>
              {displayDate(p.paid_on)} · {p.accounts.name} ·{' '}
              {formatCents(p.amount_cents)}
            </Text>
          ))}
          <Text style={s.title}>Compras e parcelas</Text>
          {detail.items.map((p) => (
            <View key={p.purchase_id + '-' + p.installment_no} style={s.panel}>
              <Text style={s.label}>
                {p.description} · {formatCents(p.amount_cents)}
              </Text>
              <Text style={s.info}>
                {displayDate(p.purchased_on)} · {p.installment_no}/
                {p.installments} · {p.responsible || 'Eu'}
              </Text>
            </View>
          ))}
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  gap: { gap: 14 },
  panel: {
    gap: 12,
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
  },
  title: { color: 'white', fontSize: 19, fontWeight: 'bold' },
  info: { color: theme.muted, fontSize: 16, lineHeight: 22 },
  label: { color: 'white', fontSize: 16, fontWeight: '600' },
  link: { color: theme.accent, textAlign: 'center', fontWeight: 'bold' },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  button: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#42577A',
    alignItems: 'center',
  },
  input: {
    backgroundColor: theme.background,
    color: 'white',
    fontSize: 16,
    padding: 14,
    borderRadius: 10,
  },
  error: { color: '#FFADA9' },
});
