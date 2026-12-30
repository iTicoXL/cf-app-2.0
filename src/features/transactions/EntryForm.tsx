import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen, theme } from '../../components/Screen';
import { supabase } from '../../services/supabase';
import { parseCents, formatCents } from '../../utils/money';
import { displayDate, dueDates, today } from '../bills/dates';
import { methods, prepareEntry, type Kind, type Payment } from './entry';
import { useOptions, type Option } from './useOptions';
import { optionsFor } from '../categories/names';
import type { Movement } from './TransactionList';

function Choices({
  label,
  items,
  selected,
  choose,
  disabled,
}: {
  label: string;
  items: Option[];
  selected: string;
  choose: (id: string) => void;
  disabled: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={s.choices}
    >
      {items.map(({ id, name }) => (
        <Pressable
          key={id}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected === id }}
          disabled={disabled}
          style={[s.chip, selected === id && s.selected]}
          onPress={() => choose(id)}
        >
          <Text style={selected === id ? s.button : s.hint}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Selector({
  label,
  list,
  href,
  selected,
  choose,
  disabled,
}: {
  label: string;
  list: ReturnType<typeof useOptions>;
  href: '/categorias' | '/contas-bancarias';
  selected: string;
  choose: (id: string) => void;
  disabled: boolean;
}) {
  return (
    <>
      <View style={s.row}>
        <Text style={s.label}>{label}</Text>
        {!disabled && (
          <Link href={href} style={s.link}>
            {href === '/categorias'
              ? 'Gerenciar categorias'
              : 'Gerenciar contas'}
          </Link>
        )}
      </View>
      {list.loading ? (
        <Text style={s.hint}>Carregando…</Text>
      ) : list.failed ? (
        <Pressable accessibilityRole="button" onPress={list.reload}>
          <Text style={s.link}>Falha ao carregar. Tentar novamente</Text>
        </Pressable>
      ) : list.options.length === 0 ? (
        <Text style={s.hint}>
          {href === '/categorias'
            ? 'Cadastre uma categoria para continuar.'
            : 'Cadastre uma conta bancária para continuar.'}
        </Text>
      ) : (
        <Choices
          label={label}
          items={list.options}
          selected={selected}
          choose={choose}
          disabled={disabled}
        />
      )}
    </>
  );
}

const paymentOptions = Object.entries(methods).map(([id, name]) => ({
  id,
  name,
}));

export type EditableMovement = Movement & {
  account_id: string;
  category_id: string | null;
};

export function EntryForm({
  kind: initialKind,
  edit,
}: {
  kind: Kind;
  edit?: { item: EditableMovement; close: () => void };
}) {
  const item = edit?.item;
  const [kind, setKind] = useState(initialKind);
  const income = kind === 'receita';
  const accounts = useOptions('accounts');
  const categories = useOptions('categories');
  const available = categories.legacy
    ? categories.options
    : optionsFor(categories.options, kind);
  const [description, setDescription] = useState(item?.description ?? '');
  const [value, setValue] = useState(() =>
    item
      ? String(Math.abs(item.amount_cents))
          .padStart(3, '0')
          .replace(/(..)$/, ',$1')
      : '',
  );
  const [date, setDate] = useState(() =>
    displayDate(item?.occurred_on ?? today()),
  );
  const [account, setAccount] = useState(item?.account_id ?? '');
  const [category, setCategory] = useState(item?.category_id ?? '');
  const [payment, setPayment] = useState<Payment | ''>(
    item?.payment_method ?? '',
  );
  const [responsible, setResponsible] = useState(item?.responsible ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<number | null>(null);
  const waiting =
    busy ||
    accounts.loading ||
    categories.loading ||
    accounts.failed ||
    categories.failed;

  async function save() {
    if (!supabase || waiting) return;
    if (categories.legacy && income && !category)
      return setError(
        'Aplique a migração de categorias no Supabase para salvar receitas sem categoria.',
      );
    if (category && !available.some((item) => item.id === category)) {
      setCategory('');
      return setError('A categoria mudou. Confira a seleção antes de salvar.');
    }
    const { record, error: issue } = prepareEntry({
      kind,
      description,
      cents: parseCents(value),
      date: dueDates(date, 1)[0],
      account: accounts.options.find((item) => item.id === account)?.id ?? '',
      category,
      payment,
      notes,
      responsible,
    });
    if (!record) return setError(issue);
    setBusy(true);
    setError('');
    try {
      const { error } = item
        ? await supabase
            .from('transactions')
            .update(record)
            .eq('id', item.id)
            .select('id')
            .single()
        : await supabase.from('transactions').insert(record);
      if (error?.code === 'PGRST116')
        return setError(
          'Movimentação indisponível. Volte à lista e confira os dados.',
        );
      if (error?.code === '23503' || error?.code === '23514') {
        accounts.reload();
        categories.reload();
        return setError('A conta ou categoria mudou. Confira as opções.');
      }
      if (error) throw error;
      if (edit) return edit.close();
      setSaved(record.amount_cents);
    } catch {
      setError(
        'Não foi possível confirmar o registro. Confira Movimentos antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (saved !== null)
    return (
      <Screen title={income ? 'Receita registrada' : 'Despesa registrada'}>
        <Text style={s.hint}>
          {description.trim()} · {date}
        </Text>
        <Text style={[s.value, { color: income ? '#72DEBC' : '#FFADA9' }]}>
          {formatCents(saved)}
        </Text>
        <Link replace href="/movimentos" style={s.link}>
          Ver movimentos
        </Link>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setSaved(null);
            setDescription('');
            setValue('');
            setDate(displayDate(today()));
            setAccount('');
            setCategory('');
            setPayment('');
            setResponsible('');
            setNotes('');
          }}
        >
          <Text style={s.link}>Registrar outra {kind}</Text>
        </Pressable>
      </Screen>
    );

  const field = {
    editable: !busy,
    style: s.input,
    placeholderTextColor: '#96A9C5',
  };
  return (
    <Screen
      title={
        edit ? 'Editar movimentação' : income ? 'Nova receita' : 'Nova despesa'
      }
    >
      <View style={s.form}>
        {edit && (
          <Choices
            label="Tipo"
            items={[
              { id: 'receita', name: 'Receita' },
              { id: 'despesa', name: 'Despesa' },
            ]}
            selected={kind}
            disabled={waiting}
            choose={(id) => {
              const next = id as Kind;
              if (
                !categories.legacy &&
                !optionsFor(categories.options, next).some(
                  (c) => c.id === category,
                )
              )
                setCategory('');
              setKind(next);
              setError('');
            }}
          />
        )}
        <Text style={s.label}>Descrição</Text>
        <TextInput
          {...field}
          accessibilityLabel="Descrição"
          value={description}
          onChangeText={setDescription}
          maxLength={200}
          placeholder={income ? 'Ex.: Salário' : 'Ex.: Supermercado'}
        />
        <View style={s.row}>
          <View style={s.half}>
            <Text style={s.label}>Valor (R$)</Text>
            <TextInput
              {...field}
              accessibilityLabel="Valor"
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder="0,00"
              maxLength={22}
            />
          </View>
          <View style={s.half}>
            <Text style={s.label}>Data</Text>
            <TextInput
              {...field}
              accessibilityLabel="Data"
              value={date}
              keyboardType="number-pad"
              selectTextOnFocus
              placeholder="DD/MM/AAAA"
              onChangeText={(text) =>
                setDate(
                  text
                    .replace(/\D/g, '')
                    .slice(0, 8)
                    .replace(/^(\d{2})(\d)/, '$1/$2')
                    .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2'),
                )
              }
            />
          </View>
        </View>
        <Selector
          label="Conta bancária"
          href="/contas-bancarias"
          list={accounts}
          selected={account}
          choose={setAccount}
          disabled={busy}
        />
        <Selector
          label={
            income && !categories.legacy ? 'Origem (opcional)' : 'Categoria'
          }
          href="/categorias"
          list={{ ...categories, options: available }}
          selected={category}
          choose={setCategory}
          disabled={busy}
        />
        {categories.legacy && (
          <Text style={s.hint}>
            Tipos de categoria pendentes de atualização no Supabase.
          </Text>
        )}
        <Text style={s.label}>
          {income ? 'Forma de recebimento' : 'Forma de pagamento'}
        </Text>
        <Choices
          label="Forma de pagamento"
          items={paymentOptions}
          selected={payment}
          choose={(id) => setPayment(id as Payment)}
          disabled={busy}
        />
        {payment === 'credito' && (
          <Text style={s.hint}>
            O registro no crédito ainda não gera parcelas nem faturas.
          </Text>
        )}
        <Text style={s.label}>Responsável (opcional)</Text>
        <TextInput
          {...field}
          accessibilityLabel="Responsável"
          value={responsible}
          onChangeText={setResponsible}
          placeholder="Nome da pessoa"
        />
        <Text style={s.label}>Observações (opcional)</Text>
        <TextInput
          {...field}
          accessibilityLabel="Observações"
          multiline
          style={[s.input, { minHeight: 80, textAlignVertical: 'top' }]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Detalhes da movimentação"
        />
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
            {error}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={waiting}
          style={[s.primary, waiting && { opacity: 0.6 }]}
          onPress={save}
        >
          <Text style={s.button}>
            {busy ? 'Salvando…' : edit ? 'Salvar alterações' : 'Salvar ' + kind}
          </Text>
        </Pressable>
        {edit ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={edit.close}
          >
            <Text style={s.link}>Cancelar</Text>
          </Pressable>
        ) : (
          <Link href="/movimentos" style={s.link}>
            Ver movimentos
          </Link>
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  form: { gap: 12 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: 12,
  },
  half: { flex: 1, minWidth: 128, gap: 10 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: theme.card,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: '100%',
    minHeight: 46,
    justifyContent: 'center',
  },
  selected: { backgroundColor: theme.accent },
  label: { color: 'white', fontWeight: '600', fontSize: 16 },
  link: {
    color: theme.accent,
    fontWeight: '600',
    paddingVertical: 14,
    fontSize: 15,
  },
  input: {
    backgroundColor: theme.card,
    padding: 14,
    fontSize: 16,
    color: 'white',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#435A76',
  },
  hint: { color: theme.muted, fontSize: 15, lineHeight: 22 },
  value: { fontWeight: 'bold', fontSize: 30, marginVertical: 18 },
  primary: { backgroundColor: theme.accent, borderRadius: 12, padding: 16 },
  button: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.background,
    textAlign: 'center',
  },
});
