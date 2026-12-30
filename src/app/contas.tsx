import { useCallback, useEffect, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Choices, EntryForm } from '../features/transactions/EntryForm';
import { methods, type Payment } from '../features/transactions/entry';
import { useOptions } from '../features/transactions/useOptions';
import { optionsFor } from '../features/categories/names';
import { useCardLimits } from '../features/cards/useCardLimits';
import {
  billColumns,
  recurrences,
  type Recurrence,
  type Bill,
} from '../features/bills/links';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen, theme } from '../components/Screen';
import {
  displayDate,
  dueDates,
  shiftMonth,
  today,
} from '../features/bills/dates';
import { supabase } from '../services/supabase';
import { formatCents, parseCents } from '../utils/money';

const choices = (labels: Record<string, string>) =>
  Object.entries(labels).map(([id, name]) => ({ id, name }));
const months = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export default function Bills() {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [items, setItems] = useState<Bill[]>([]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [count, setCount] = useState('1');
  const [recurrence, setRecurrence] = useState<Recurrence>('once');
  const [method, setMethod] = useState<Payment>('pix');
  const [category, setCategory] = useState('');
  const [account, setAccount] = useState('');
  const [card, setCard] = useState('');
  const [settling, setSettling] = useState<Bill | null>(null);
  const accounts = useOptions('accounts');
  const categories = useOptions('categories');
  const expenses = optionsFor(categories.options, 'despesa');
  const cards = useCardLimits(editing && method === 'credito');
  const credit = method === 'credito';
  const recurring = recurrence === 'fixed' || recurrence === 'variable';
  useFocusEffect(
    useCallback(() => {
      setReload((n) => n + 1);
    }, []),
  );

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!supabase) return;
      const generated = await supabase
        .rpc('ensure_bill_month', { p_month: month + '-01' })
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      setMissing(generated.error?.code === 'PGRST202');
      if (generated.error) {
        setFailed(true);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from('bills')
        .select(billColumns)
        .gte('due_on', month + '-01')
        .lt('due_on', shiftMonth(month, 1) + '-01')
        .order('due_on')
        .order('name')
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      setItems(data ?? []);
      setFailed(!!error);
      setLoading(false);
    }
    void load();
    return () => controller.abort();
  }, [month, reload]);

  function refresh(next: string) {
    setLoading(true);
    setFailed(false);
    setError('');
    setMonth(next);
    setReload((n) => n + 1);
  }

  async function save() {
    if (!supabase || busy) return;
    const cents = parseCents(amount);
    if (!name.trim()) return setError('Informe a descrição da conta.');
    if (!cents || cents < 0)
      return setError('Informe um valor positivo, como 89,90.');
    if (
      recurrence === 'limited' &&
      (!/^\d{1,3}$/.test(count) || Number(count) < 1 || Number(count) > 120)
    )
      return setError('Informe de 1 a 120 meses.');
    if (!expenses.some((c) => c.id === category))
      return setError('Selecione a categoria da despesa.');
    if (
      credit
        ? !cards.cards.some((c) => c.id === card)
        : !accounts.options.some((a) => a.id === account)
    )
      return setError(
        credit ? 'Escolha um cartão ativo.' : 'Escolha a conta bancária.',
      );
    const dates = dueDates(date, recurrence === 'limited' ? Number(count) : 1);
    if (!dates.length)
      return setError('Confira o vencimento. Use o formato DD/MM/AAAA.');
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.from('bills').insert(
        dates.map((due_on) => ({
          name: name.trim(),
          amount_cents: cents,
          due_on,
          recurrence,
          anchor_day: recurring ? Number(due_on.slice(-2)) : null,
          payment_method: method,
          category_id: category,
          card_id: credit ? card : null,
          account_id: credit ? null : account,
        })),
      );
      if (error) throw error;
      setEditing(false);
      refresh(dates[0].slice(0, 7));
    } catch {
      setError(
        'Não foi possível confirmar o cadastro. Confira a lista antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function reopenLegacy(item: Bill) {
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('bills')
        .update({ paid_on: null })
        .eq('id', item.id)
        .is('settlement_id', null)
        .select('paid_on')
        .single();
      if (error || !data) throw error;
      setItems((rows) =>
        rows.map((row) =>
          row.id === item.id ? { ...row, paid_on: data.paid_on } : row,
        ),
      );
    } catch {
      setError('Não foi possível atualizar o pagamento. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (!supabase)
    return (
      <Screen>
        <Text style={s.text}>
          Entre com uma conta do Supabase para registrar vencimentos.
        </Text>
      </Screen>
    );
  const pending = items.filter((item) => !item.paid_on);
  const total = pending.reduce((sum, item) => sum + item.amount_cents, 0);
  const day = today();
  const [year, number] = month.split('-');
  const fields = {
    style: s.input,
    editable: !busy,
    placeholderTextColor: '#93A4BB',
  };
  const alert = error ? (
    <Text accessibilityRole="alert" style={s.warning}>
      {error}
    </Text>
  ) : null;
  if (settling)
    return (
      <EntryForm
        kind="despesa"
        settle={{
          bill: settling,
          close: () => setSettling(null),
          done: () => {
            setSettling(null);
            refresh(month);
          },
        }}
      />
    );
  if (editing)
    return (
      <Screen>
        <View style={s.stack}>
          <Text style={s.title}>Nova conta a pagar</Text>
          <Text style={s.label}>Descrição</Text>
          <TextInput
            {...fields}
            accessibilityLabel="Descrição"
            placeholder="Luz, gás, internet, parcela…"
            value={name}
            onChangeText={setName}
            maxLength={100}
          />
          <Text style={s.label}>Recorrência</Text>
          <Choices
            label="Recorrência"
            items={choices(recurrences)}
            selected={recurrence}
            choose={(id) => setRecurrence(id as Recurrence)}
            disabled={busy}
          />
          <Text style={s.label}>
            {recurrence === 'variable'
              ? 'Valor estimado (R$)'
              : 'Valor por vencimento (R$)'}
          </Text>
          <TextInput
            {...fields}
            accessibilityLabel="Valor por vencimento"
            keyboardType="decimal-pad"
            placeholder="0,00"
            value={amount}
            onChangeText={setAmount}
          />
          <Text style={s.label}>Primeiro vencimento</Text>
          <TextInput
            {...fields}
            accessibilityLabel="Primeiro vencimento"
            keyboardType="number-pad"
            placeholder="DD/MM/AAAA"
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
          {recurrence === 'limited' && (
            <>
              <Text style={s.label}>Quantidade de meses</Text>
              <TextInput
                {...fields}
                accessibilityLabel="Quantidade de meses"
                value={count}
                onChangeText={setCount}
                keyboardType="number-pad"
                maxLength={3}
              />
            </>
          )}
          {recurring && (
            <Text style={s.text}>
              Repete todo mês.{' '}
              {recurrence === 'variable'
                ? 'Confirme o valor real em cada baixa.'
                : 'O valor previsto se repete.'}
            </Text>
          )}
          <Text style={s.label}>Categoria</Text>
          <Choices
            label="Categoria"
            items={expenses}
            selected={category}
            choose={setCategory}
            disabled={busy}
          />
          <Link href="/categorias" style={s.link}>
            Gerenciar categorias
          </Link>
          <Text style={s.label}>Forma de pagamento prevista</Text>
          <Choices
            label="Forma de pagamento"
            items={choices(methods)}
            selected={method}
            choose={(id) => setMethod(id as Payment)}
            disabled={busy}
          />
          <Text style={s.label}>
            {credit ? 'Cartão de crédito' : 'Conta bancária'}
          </Text>
          <Choices
            label={credit ? 'Cartão' : 'Conta bancária'}
            items={credit ? cards.cards : accounts.options}
            selected={credit ? card : account}
            choose={credit ? setCard : setAccount}
            disabled={busy}
          />
          <Link href={credit ? '/cartoes' : '/contas-bancarias'} style={s.link}>
            {credit ? 'Gerenciar cartões' : 'Gerenciar contas bancárias'}
          </Link>
          {alert}
          <Pressable
            style={s.primary}
            accessibilityRole="button"
            disabled={busy}
            onPress={save}
          >
            <Text style={s.button}>{busy ? 'Salvando…' : 'Salvar conta'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setEditing(false);
              setError('');
            }}
          >
            <Text style={s.link}>Cancelar</Text>
          </Pressable>
        </View>
      </Screen>
    );

  return (
    <Screen>
      <View style={s.stack}>
        <View style={s.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            disabled={busy}
            onPress={() => refresh(shiftMonth(month, -1))}
          >
            <Text style={s.arrow}>‹</Text>
          </Pressable>
          <Text style={s.title}>
            {months[Number(number) - 1]} {year}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            disabled={busy}
            onPress={() => refresh(shiftMonth(month, 1))}
          >
            <Text style={s.arrow}>›</Text>
          </Pressable>
        </View>
        {loading ? (
          <Text style={s.text}>Carregando contas…</Text>
        ) : failed ? (
          <Pressable accessibilityRole="button" onPress={() => refresh(month)}>
            {missing && (
              <Text style={s.text}>
                Aplique a migração de integração das contas no Supabase para
                ativar as baixas vinculadas.
              </Text>
            )}
            <Text style={s.link}>Falha ao carregar. Tentar novamente</Text>
          </Pressable>
        ) : (
          <>
            <View style={s.card}>
              <Text style={s.text}>Em aberto no mês</Text>
              <Text style={s.total}>{formatCents(total)}</Text>
              <Text style={s.text}>
                Pendentes: {pending.length} · Pagas:{' '}
                {items.length - pending.length}
              </Text>
            </View>
            <Pressable
              style={s.primary}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setName('');
                setAmount('');
                setDate('');
                setCount('1');
                setRecurrence('once');
                setMethod('pix');
                setCategory('');
                setCard('');
                setAccount('');
                setError('');
                setEditing(true);
              }}
            >
              <Text style={s.button}>+ Nova conta a pagar</Text>
            </Pressable>
            {alert}
            {!items.length ? (
              <Text style={s.text}>
                Nenhuma conta vence neste mês. Cadastre luz, gás, internet ou
                uma parcela.
              </Text>
            ) : (
              <Text style={s.text}>
                Confirme a cobrança para registrar a despesa uma única vez. No
                crédito, o saldo bancário só muda ao pagar a fatura.
              </Text>
            )}
            {items.map((item) => (
              <View style={s.card} key={item.id}>
                <View style={s.row}>
                  <Text style={[s.title, { flexShrink: 1 }]}>{item.name}</Text>
                  <Text style={s.label}>
                    {formatCents(item.paid_cents ?? item.amount_cents)}
                  </Text>
                </View>
                <Text style={s.text}>
                  Vencimento em {displayDate(item.due_on)}
                </Text>
                <Text style={s.text}>
                  {recurrences[item.recurrence]} ·{' '}
                  {item.settled_method
                    ? methods[item.settled_method]
                    : item.payment_method
                      ? methods[item.payment_method]
                      : 'Escolher na baixa'}
                </Text>
                {item.paid_cents != null &&
                  item.paid_cents !== item.amount_cents && (
                    <Text style={s.text}>
                      Previsto · {formatCents(item.amount_cents)}
                    </Text>
                  )}
                <View style={s.row}>
                  <Text
                    style={
                      item.paid_on
                        ? s.paid
                        : item.due_on < day
                          ? s.warning
                          : s.text
                    }
                  >
                    {item.paid_on
                      ? (item.settled_method === 'credito'
                          ? 'Cobrada no cartão em '
                          : 'Paga em ') + displayDate(item.paid_on)
                      : item.due_on < day
                        ? 'Vencida'
                        : item.due_on === day
                          ? 'Vence hoje'
                          : 'Pendente'}
                  </Text>
                  {item.settlement_id ? (
                    <Link
                      style={s.link}
                      href={{
                        pathname: '/movimentacao',
                        params: { id: item.settlement_id, acao: 'excluir' },
                      }}
                    >
                      Desfazer baixa
                    </Link>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() =>
                        item.paid_on ? reopenLegacy(item) : setSettling(item)
                      }
                    >
                      <Text style={s.link}>
                        {item.paid_on
                          ? 'Desfazer baixa antiga'
                          : item.payment_method === 'credito'
                            ? 'Confirmar cobrança'
                            : 'Dar baixa'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ))}
          </>
        )}
      </View>
    </Screen>
  );
}
const s = StyleSheet.create({
  stack: { gap: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: { fontSize: 20, fontWeight: 'bold', color: 'white' },
  text: { fontSize: 15, lineHeight: 22, color: theme.muted },
  label: { fontWeight: '600', color: 'white', fontSize: 16 },
  total: { fontWeight: 'bold', fontSize: 30, color: 'white' },
  arrow: {
    fontSize: 30,
    color: theme.accent,
    textAlign: 'center',
    width: 44,
    lineHeight: 44,
  },
  link: {
    color: theme.accent,
    textAlign: 'center',
    fontWeight: '600',
    paddingVertical: 14,
  },
  card: { backgroundColor: theme.card, borderRadius: 18, padding: 18, gap: 7 },
  primary: { backgroundColor: theme.accent, borderRadius: 12, padding: 16 },
  button: {
    color: theme.background,
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 16,
  },
  input: {
    color: 'white',
    fontSize: 16,
    borderColor: '#435A76',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    backgroundColor: theme.card,
  },
  warning: { color: '#FFADA9' },
  paid: { color: '#72DEBC' },
});
