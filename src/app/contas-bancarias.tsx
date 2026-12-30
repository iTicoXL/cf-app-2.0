import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { formatCents, parseCents } from '../utils/money';
import { supabase } from '../services/supabase';

const types = ['Corrente', 'Poupança', 'Pagamento', 'Investimento', 'Outra'];
const columns = 'id, name, bank_name, account_type, opening_balance_cents';

type Account = {
  id: string;
  name: string;
  bank_name: string | null;
  account_type: string;
  opening_balance_cents: number;
  balance_cents?: number;
  invoice_paid_cents?: number;
  reimbursed_cents?: number;
};

export default function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bank, setBank] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState(types[0]);
  const [balance, setBalance] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!supabase) return;
      const { data, error } = await supabase
        .from('account_balances')
        .select('*')
        .order('name')
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      setLoading(false);
      setFailed(!!error);
      if (data) setAccounts(data);
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  function reset() {
    setName('');
    setBank('');
    setBalance('');
    setType(types[0]);
    setError('');
    setEditing(false);
  }

  async function save() {
    if (!supabase || saving) return;
    const cents = parseCents(balance.trim() || '0');
    if (!bank.trim()) return setError('Informe o nome do banco.');
    if (!name.trim()) return setError('Dê um nome à conta para identificá-la.');
    if (cents === null)
      return setError(
        'Confira o saldo. Use vírgula para os centavos, como em 1.250,50.',
      );
    const duplicate =
      'Você já tem uma conta com esse nome. Escolha outra identificação.';
    if (
      accounts.some(
        (item) =>
          item.name.toLocaleLowerCase('pt-BR') ===
          name.trim().toLocaleLowerCase('pt-BR'),
      )
    )
      return setError(duplicate);
    setSaving(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('accounts')
        .insert({
          name: name.trim(),
          bank_name: bank.trim(),
          account_type: type,
          opening_balance_cents: cents,
        })
        .select(columns)
        .single();
      if (error?.code === '23505') return setError(duplicate);
      if (error || !data) throw error;
      setAccounts((current) =>
        [...current, data].sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR'),
        ),
      );
      setNotice('Conta cadastrada com sucesso.');
      reset();
    } catch {
      setError(
        'Não foi possível confirmar o cadastro. Verifique a conexão e recarregue a lista antes de tentar novamente.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (!supabase)
    return (
      <Screen>
        <Text style={s.detail}>
          O cadastro de contas requer uma sessão do Supabase. A demonstração não
          salva dados.
        </Text>
      </Screen>
    );
  if (loading)
    return (
      <Screen>
        <Text style={s.detail}>Carregando contas…</Text>
      </Screen>
    );
  if (failed)
    return (
      <Screen>
        <Text style={s.detail}>Não foi possível carregar suas contas.</Text>
        <Pressable
          accessibilityRole="button"
          style={s.action}
          onPress={() => {
            setLoading(true);
            retry(attempt + 1);
          }}
        >
          <Text style={s.actionText}>Tentar novamente</Text>
        </Pressable>
      </Screen>
    );

  const total = accounts.reduce(
    (sum, item) => sum + (item.balance_cents ?? item.opening_balance_cents),
    0,
  );

  return (
    <Screen>
      {editing ? (
        <View style={s.form}>
          <Text accessibilityRole="header" style={s.heading}>
            Nova conta
          </Text>
          <Text style={s.label}>Banco ou instituição</Text>
          <TextInput
            accessibilityLabel="Banco ou instituição"
            value={bank}
            onChangeText={setBank}
            editable={!saving}
            style={s.input}
            placeholder="Ex.: Banco do Brasil"
            placeholderTextColor="#93A4BB"
            maxLength={100}
          />
          <Text style={s.label}>Nome da conta</Text>
          <TextInput
            accessibilityLabel="Nome da conta"
            value={name}
            onChangeText={setName}
            editable={!saving}
            style={s.input}
            placeholder="Ex.: Conta principal"
            placeholderTextColor="#93A4BB"
            maxLength={100}
          />
          <Text style={s.detail}>
            Use um apelido. Não informe agência, número ou senha.
          </Text>
          <Text style={s.label}>Tipo de conta</Text>
          <View style={s.options}>
            {types.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: type === option }}
                disabled={saving}
                style={[s.option, type === option && s.selected]}
                onPress={() => setType(option)}
              >
                <Text style={type === option ? s.actionText : s.detail}>
                  {option}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.label}>Saldo inicial (R$)</Text>
          <TextInput
            accessibilityLabel="Saldo inicial (R$)"
            style={s.input}
            keyboardType="decimal-pad"
            value={balance}
            onChangeText={setBalance}
            editable={!saving}
            maxLength={22}
            placeholder="0,00"
            placeholderTextColor="#93A4BB"
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: balance.startsWith('-') }}
            disabled={saving}
            style={s.toggle}
            onPress={() =>
              setBalance(
                balance.startsWith('-') ? balance.slice(1) : '-' + balance,
              )
            }
          >
            <Text style={s.link}>
              {balance.startsWith('-') ? '☑' : '☐'} Saldo negativo
            </Text>
          </Pressable>
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            style={s.action}
            onPress={save}
          >
            <Text style={s.actionText}>
              {saving ? 'Salvando…' : 'Salvar conta'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            style={s.toggle}
            onPress={reset}
          >
            <Text style={s.link}>Cancelar</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={s.card}>
            <Text style={s.detail}>Saldo atual das contas</Text>
            <Text style={s.total}>{formatCents(total)}</Text>
            <Text style={s.detail}>
              {accounts.length === 1
                ? '1 conta cadastrada'
                : accounts.length + ' contas cadastradas'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            style={s.action}
            onPress={() => {
              setEditing(true);
              setNotice('');
            }}
          >
            <Text style={s.actionText}>+ Nova conta</Text>
          </Pressable>
          {!!notice && (
            <Text accessibilityLiveRegion="polite" style={s.success}>
              {notice}
            </Text>
          )}
          <Text style={s.section}>Contas bancárias</Text>
          {!accounts.length && (
            <Text style={s.detail}>
              Cadastre sua primeira conta para acompanhar os saldos por
              instituição.
            </Text>
          )}
          {accounts.map((item) => (
            <View key={item.id} style={s.card}>
              <Text style={s.heading}>{item.name}</Text>
              <Text style={s.detail}>
                {item.bank_name ?? 'Banco não informado'} · {item.account_type}
              </Text>
              <View style={s.row}>
                <Text style={s.detail}>Saldo atual</Text>
                <Text
                  style={[
                    s.amount,
                    (item.balance_cents ?? item.opening_balance_cents) < 0 &&
                      s.error,
                  ]}
                >
                  {formatCents(
                    item.balance_cents ?? item.opening_balance_cents,
                  )}
                </Text>
              </View>
              <Text style={s.detail}>
                Saldo inicial · {formatCents(item.opening_balance_cents)}
              </Text>
              {!!item.reimbursed_cents && (
                <Text style={s.detail}>
                  Reembolsos recebidos · {formatCents(item.reimbursed_cents)}
                </Text>
              )}
              {!!item.invoice_paid_cents && (
                <Text style={s.detail}>
                  Faturas pagas · {formatCents(item.invoice_paid_cents)}
                </Text>
              )}
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 20,
    gap: 6,
    marginBottom: 14,
  },
  heading: { fontSize: 21, fontWeight: 'bold', color: 'white' },
  section: {
    fontSize: 19,
    fontWeight: 'bold',
    color: 'white',
    marginTop: 26,
    marginBottom: 14,
  },
  total: { color: 'white', fontSize: 30, fontWeight: 'bold' },
  amount: { color: 'white', fontSize: 18, fontWeight: '600' },
  detail: { color: theme.muted, fontSize: 15, lineHeight: 21 },
  label: { fontWeight: '600', fontSize: 16, color: 'white', marginTop: 10 },
  form: { gap: 10 },
  input: {
    fontSize: 16,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#435A76',
    color: 'white',
    padding: 14,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: theme.card,
    borderRadius: 22,
  },
  selected: { backgroundColor: theme.accent },
  action: { backgroundColor: theme.accent, borderRadius: 12, padding: 16 },
  actionText: {
    color: theme.background,
    fontSize: 16,
    textAlign: 'center',
    fontWeight: 'bold',
  },
  toggle: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  link: { color: theme.accent, fontWeight: '600', fontSize: 16 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  error: { color: '#FFADA9' },
  success: { color: '#72DEBC', marginTop: 16 },
});
