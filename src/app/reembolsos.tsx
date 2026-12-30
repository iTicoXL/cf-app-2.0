import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useState, useCallback, useEffect } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { supabase } from '../services/supabase';
import { formatCents, parseCents } from '../utils/money';
import { displayDate, dueDates, today } from '../features/bills/dates';
import { useOptions } from '../features/transactions/useOptions';

type Debt = {
  id: string;
  description: string;
  responsible: string;
  card_name: string;
  purchased_on: string;
  total_cents: number;
  reimbursement_cents: number;
  received_cents: number;
  pending_cents: number;
  revision: number;
};
type Receipt = {
  id: string;
  amount_cents: number;
  received_on: string;
  accounts: { name: string };
};
function Button({
  label,
  run,
  selected = false,
  disabled = false,
  danger = false,
}: {
  label: string;
  run: () => void;
  selected?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={run}
      style={[
        s.button,
        selected && { backgroundColor: theme.accent },
        disabled && { opacity: 0.55 },
      ]}
    >
      <Text
        style={[
          s.link,
          selected && { color: theme.background },
          danger && s.error,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Summary({ debt: d }: { debt: Debt }) {
  return (
    <View style={s.panel}>
      <Text style={s.title}>
        {d.responsible} · {d.description}
      </Text>
      <Text style={s.info}>
        {d.card_name} · {displayDate(d.purchased_on)}
      </Text>
      <Text style={s.info}>
        Compra {formatCents(d.total_cents)} · Sua parte{' '}
        {formatCents(d.total_cents - d.reimbursement_cents)}
      </Text>
      <Text style={s.text}>
        Combinado {formatCents(d.reimbursement_cents)} · Recebido{' '}
        {formatCents(d.received_cents)}
      </Text>
      <Text
        style={[s.title, { color: d.pending_cents ? '#FFD086' : '#72DEBC' }]}
      >
        {d.pending_cents
          ? 'A receber ' + formatCents(d.pending_cents)
          : 'Quitado'}
      </Text>
    </View>
  );
}
export default function Reimbursements() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [selected, select] = useState(id ?? '');
  const [search, setSearch] = useState('');
  const [paid, setPaid] = useState(false);
  const [notice, setNotice] = useState('');
  const [rows, setRows] = useState<Debt[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const refresh = useCallback(() => {
    setRows(undefined);
    setFailed(false);
    retry((n) => n + 1);
  }, []);
  useFocusEffect(
    useCallback(() => {
      retry((n) => n + 1);
    }, []),
  );
  useEffect(() => {
    if (!attempt || !supabase) return;
    const client = supabase;
    const ctrl = new AbortController();
    async function load() {
      const result: Debt[] = [];
      while (!ctrl.signal.aborted) {
        const start = result.length;
        const { data, error, count } = await client
          .from('reimbursement_balances')
          .select('*', { count: 'exact' })
          .order('purchased_on', { ascending: false })
          .order('id')
          .range(start, start + 499)
          .abortSignal(ctrl.signal)
          .returns<Debt[]>();
        if (ctrl.signal.aborted) return;
        if (error || !data || count === null || (!data.length && start)) {
          setFailed(true);
          return;
        }
        result.push(...data);
        if (result.length >= count) break;
      }
      if (!ctrl.signal.aborted) {
        setFailed(false);
        setRows(result);
      }
    }
    void load();
    return () => ctrl.abort();
  }, [attempt]);
  if (!supabase)
    return (
      <Screen title="Reembolsos">
        <Text style={s.info}>
          Conecte o Supabase para consultar reembolsos.
        </Text>
      </Screen>
    );
  const current = rows?.find((d) => d.id === selected);
  const filtered =
    rows?.filter((d) =>
      d.responsible
        .toLocaleLowerCase('pt-BR')
        .includes(search.trim().toLocaleLowerCase('pt-BR')),
    ) ?? [];
  const list = filtered.filter((d) => (d.pending_cents === 0) === paid);
  return (
    <Screen title="Compras de terceiros">
      <View style={s.gap}>
        {!!notice && (
          <Text style={{ color: '#72DEBC' }} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}
        {failed ? (
          <Button label="Falha ao carregar. Tentar novamente" run={refresh} />
        ) : !rows ? (
          <Text style={s.info}>Carregando…</Text>
        ) : current ? (
          <Detail
            key={current.id}
            debt={current}
            refresh={refresh}
            back={() => {
              select('');
              setPaid(!current.pending_cents);
              setNotice('');
            }}
            done={(message) => {
              setNotice(message);
              refresh();
            }}
          />
        ) : (
          <>
            <TextInput
              accessibilityLabel="Buscar responsável"
              placeholder="Buscar por responsável"
              placeholderTextColor={theme.muted}
              style={s.input}
              value={search}
              onChangeText={setSearch}
            />
            <View style={s.panel}>
              <Text style={s.info}>
                {search.trim() ? 'Totais da busca' : 'Todos os cartões'}
              </Text>
              <Text style={s.title}>
                A receber ·{' '}
                {formatCents(
                  filtered.reduce((sum, d) => sum + d.pending_cents, 0),
                )}
              </Text>
              <Text style={s.text}>
                Recebido ·{' '}
                {formatCents(
                  filtered.reduce((sum, d) => sum + d.received_cents, 0),
                )}
              </Text>
            </View>
            <View style={s.row}>
              <Button
                label="Pendentes"
                selected={!paid}
                run={() => setPaid(false)}
              />
              <Button
                label="Quitados"
                selected={paid}
                run={() => setPaid(true)}
              />
            </View>
            {!list.length && (
              <Text style={s.info}>
                {paid
                  ? 'Nenhum reembolso quitado.'
                  : 'Nenhum reembolso pendente. Para acompanhar um valor, marque a opção de reembolso ao cadastrar ou editar uma compra no crédito.'}
              </Text>
            )}
            {list.map((d) => (
              <View key={d.id}>
                <Summary debt={d} />
                <Button
                  label={
                    paid
                      ? 'Ver histórico'
                      : 'Registrar ou consultar recebimentos'
                  }
                  run={() => {
                    select(d.id);
                    setNotice('');
                  }}
                />
              </View>
            ))}
          </>
        )}
      </View>
    </Screen>
  );
}

function Detail({
  debt: d,
  back,
  refresh,
  done,
}: {
  debt: Debt;
  back: () => void;
  refresh: () => void;
  done: (message: string) => void;
}) {
  const accounts = useOptions('accounts');
  const [account, choose] = useState('');
  const [value, setValue] = useState(() =>
    String(d.pending_cents).padStart(3, '0').replace(/(..)$/, ',$1'),
  );
  const [date, setDate] = useState(() => displayDate(today()));
  const [history, setHistory] = useState<Receipt[]>();
  const [undo, setUndo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    supabase
      ?.from('card_reimbursements')
      .select('id,amount_cents,received_on,accounts(name)')
      .eq('purchase_id', d.id)
      .order('received_on', { ascending: false })
      .order('created_at', { ascending: false })
      .abortSignal(ctrl.signal)
      .returns<Receipt[]>()
      .then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        if (
          error ||
          !data ||
          data.reduce((sum, r) => sum + r.amount_cents, 0) !== d.received_cents
        )
          setError(
            'Histórico indisponível ou alterado. Atualize antes de continuar.',
          );
        else setHistory(data);
      });
    return () => ctrl.abort();
  }, [d.id, d.received_cents]);
  const amount = parseCents(value);
  const iso = dueDates(date, 1)[0];
  const validDate = iso && iso >= d.purchased_on && iso <= today();
  async function save(receipt?: Receipt) {
    if (!supabase || busy || error) return;
    if (
      !receipt &&
      (!amount ||
        amount < 1 ||
        amount > d.pending_cents ||
        !validDate ||
        !account)
    )
      return;
    setBusy(true);
    try {
      const table = supabase.from('card_reimbursements');
      const query = receipt
        ? table.delete().eq('purchase_id', d.id).eq('id', receipt.id)
        : table.insert({
            purchase_id: d.id,
            account_id: account,
            amount_cents: amount,
            received_on: iso,
            expected_received: d.received_cents,
            purchase_revision: d.revision,
          });
      const { error } = await query.select('id').single();
      if (error) throw error;
      done(
        receipt
          ? 'Recebimento desfeito. Saldo atualizado.'
          : 'Recebimento registrado. Saldo atualizado.',
      );
    } catch {
      setError(
        'Não foi possível confirmar a alteração. Atualize e confira os recebimentos antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button label="Voltar aos reembolsos" run={back} disabled={busy} />
      <Summary debt={d} />
      {!!error && (
        <>
          <Text style={s.error} accessibilityRole="alert">
            {error}
          </Text>
          <Button label="Atualizar" run={refresh} />
        </>
      )}
      {!history && !error && <Text style={s.info}>Carregando histórico…</Text>}
      {history &&
        !error &&
        d.pending_cents > 0 &&
        !undo &&
        (!open ? (
          <Button
            label="Registrar recebimento"
            run={() => setOpen(true)}
            selected
          />
        ) : (
          <View style={s.panel}>
            <Text style={s.text}>Conta que recebeu o dinheiro</Text>
            {accounts.loading ? (
              <Text style={s.info}>Carregando…</Text>
            ) : accounts.failed ? (
              <Button label="Tentar carregar contas" run={accounts.reload} />
            ) : !accounts.options.length ? (
              <Link style={s.link} href="/contas-bancarias">
                Cadastrar conta bancária
              </Link>
            ) : (
              accounts.options.map((a) => (
                <Button
                  key={a.id}
                  label={a.name}
                  selected={account === a.id}
                  disabled={busy}
                  run={() => choose(a.id)}
                />
              ))
            )}
            <Text style={s.text}>Valor recebido (R$)</Text>
            <TextInput
              accessibilityLabel="Valor recebido"
              style={s.input}
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={value}
              editable={!busy}
              onChangeText={setValue}
            />
            <Text style={s.text}>Data do recebimento</Text>
            <TextInput
              accessibilityLabel="Data do recebimento"
              style={s.input}
              keyboardType="number-pad"
              selectTextOnFocus
              value={date}
              editable={!busy}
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
            {!validDate ? (
              <Text style={s.error}>Use uma data entre a compra e hoje.</Text>
            ) : !amount || amount < 1 || amount > d.pending_cents ? (
              <Text style={s.error}>
                Informe um valor positivo até {formatCents(d.pending_cents)}.
              </Text>
            ) : (
              <>
                <Text style={s.info}>
                  Restará receber {formatCents(d.pending_cents - amount)}. O
                  saldo da conta aumenta sem gerar receita ou liberar limite do
                  cartão.
                </Text>
                <Button
                  label={
                    busy
                      ? 'Salvando…'
                      : 'Confirmar recebimento de ' + formatCents(amount)
                  }
                  run={() => save()}
                  selected
                  disabled={
                    busy || !account || accounts.loading || accounts.failed
                  }
                />
              </>
            )}
            <Button
              label="Cancelar"
              run={() => setOpen(false)}
              disabled={busy}
            />
          </View>
        ))}
      <Text style={s.title}>Histórico de recebimentos</Text>
      {history?.length === 0 && (
        <Text style={s.info}>Nenhum recebimento registrado.</Text>
      )}
      {history?.map((r) => (
        <View key={r.id} style={s.panel}>
          <Text style={s.text}>
            {displayDate(r.received_on)} · {r.accounts.name} ·{' '}
            {formatCents(r.amount_cents)}
          </Text>
          {!open &&
            !error &&
            (undo === r.id ? (
              <>
                <Text style={s.info}>
                  Desfazer retira {formatCents(r.amount_cents)} do saldo da
                  conta e devolve esse valor à pendência.
                </Text>
                <Button
                  label="Confirmar exclusão do recebimento"
                  danger
                  disabled={busy}
                  run={() => save(r)}
                />
                <Button
                  label="Cancelar"
                  disabled={busy}
                  run={() => setUndo('')}
                />
              </>
            ) : (
              !undo && (
                <Button
                  label="Desfazer recebimento"
                  run={() => setUndo(r.id)}
                />
              )
            ))}
        </View>
      ))}
    </>
  );
}
const s = StyleSheet.create({
  gap: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  panel: {
    backgroundColor: theme.card,
    gap: 12,
    padding: 16,
    borderRadius: 16,
  },
  title: { fontSize: 19, fontWeight: 'bold', color: 'white' },
  text: { fontSize: 16, color: 'white', lineHeight: 22 },
  info: { color: theme.muted, lineHeight: 22 },
  link: { color: theme.accent, fontWeight: 'bold', textAlign: 'center' },
  button: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#42577A',
    alignItems: 'center',
  },
  input: {
    fontSize: 16,
    color: 'white',
    backgroundColor: theme.background,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#42577A',
  },
  error: { color: '#FFADA9' },
});
