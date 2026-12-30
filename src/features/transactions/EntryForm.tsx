import { Link } from 'expo-router';
import { BillPicker } from '../bills/BillPicker';
import { billValue, billError, type Bill } from '../bills/links';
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
import { useCardLimits } from '../cards/useCardLimits';
import { LimitPreview } from '../cards/LimitSummary';
import { preparePurchase } from '../cards/purchase';
import { ReimbursementFields } from '../cards/ReimbursementFields';
import { schedule } from '../cards/installments';
import { Schedule } from '../cards/Purchases';

export function Choices({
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
  settle,
}: {
  kind: Kind;
  settle?: { bill: Bill; close: () => void; done: () => void };
  edit?: { item: EditableMovement; close: () => void };
}) {
  const item = edit?.item;
  const [bill, setBill] = useState<Bill | null>(settle?.bill ?? null);
  const [kind, setKind] = useState(initialKind);
  const income = kind === 'receita';
  const accounts = useOptions('accounts');
  const categories = useOptions('categories');
  const available = categories.legacy
    ? categories.options
    : optionsFor(categories.options, kind);
  const [description, setDescription] = useState(
    item?.description ?? bill?.name ?? '',
  );
  const [value, setValue] = useState(() =>
    item
      ? String(Math.abs(item.amount_cents))
          .padStart(3, '0')
          .replace(/(..)$/, ',$1')
      : bill
        ? billValue(bill)
        : '',
  );
  const [date, setDate] = useState(() =>
    displayDate(item?.occurred_on ?? today()),
  );
  const [account, setAccount] = useState(
    item?.account_id ?? bill?.account_id ?? '',
  );
  const [category, setCategory] = useState(
    item?.category_id ?? bill?.category_id ?? '',
  );
  const [payment, setPayment] = useState<Payment | ''>(
    item?.payment_method ?? bill?.payment_method ?? '',
  );
  const [responsible, setResponsible] = useState(item?.responsible ?? '');
  const [share, setShare] = useState<string | null>(null);
  const [notes, setNotes] = useState(item?.notes ?? '');
  const credit = !edit && !income && payment === 'credito';
  const {
    cards,
    status: cardStatus,
    reload: reloadCards,
  } = useCardLimits(credit);
  const [cardId, setCardId] = useState(bill?.card_id ?? '');
  const [parts, setParts] = useState('1');
  const card = cards.find((c) => c.id === cardId);
  const count = /^\d{1,3}$/.test(parts) ? Number(parts) : 0;
  const total = parseCents(value);
  const iso = dueDates(date, 1)[0];
  const rows =
    credit && card && total && iso ? schedule(card, iso, total, count) : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<number | null>(null);
  const waiting =
    busy ||
    (credit
      ? cardStatus !== 'ready' || !cards.length
      : accounts.loading || accounts.failed) ||
    categories.loading ||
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
    if (credit) {
      const { record, error: issue } = preparePurchase({
        card,
        description,
        total,
        date: iso,
        count,
        category,
        person: responsible,
        reimbursement: share === null ? undefined : parseCents(share),
        notes,
      });
      if (!record) return setError(issue);
      setBusy(true);
      setError('');
      try {
        const { error } = await supabase
          .from('card_purchases')
          .insert({ ...record, ...(bill ? { bill_id: bill.id } : {}) });
        if (bill && billError(error)) return setError(billError(error));
        if (error?.code === '23514' || error?.code === '23503') {
          reloadCards();
          categories.reload();
          return setError(
            'O cartão ou a categoria mudou. Confira os dados e os vencimentos.',
          );
        }
        if (error) throw error;
        if (settle) return settle.done();
        setSaved(-record.total_cents);
      } catch {
        setError(
          'Não foi possível confirmar a compra. Confira o histórico antes de tentar novamente.',
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    const { record, error: issue } = prepareEntry({
      kind,
      description,
      cents: total,
      date: iso,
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
        : await supabase
            .from('transactions')
            .insert({ ...record, ...(bill ? { bill_id: bill.id } : {}) });
      if (billError(error)) return setError(billError(error));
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
      if (settle) return settle.done();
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
        {bill && (
          <Text style={s.hint}>
            Baixa registrada em {bill.name} · {displayDate(bill.due_on)}
          </Text>
        )}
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
            setBill(null);
            setDescription('');
            setValue('');
            setDate(displayDate(today()));
            setAccount('');
            setCardId('');
            setParts('1');
            setCategory('');
            setPayment('');
            setResponsible('');
            setShare(null);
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
        settle
          ? 'Confirmar baixa'
          : edit
            ? 'Editar movimentação'
            : income
              ? 'Nova receita'
              : 'Nova despesa'
      }
    >
      <View style={s.form}>
        {!edit && !income && (
          <BillPicker
            bill={bill}
            locked={!!settle}
            disabled={busy}
            choose={(next) => {
              setBill(next);
              setError('');
              if (!next) return;
              if (!description.trim()) setDescription(next.name);
              if (!value.trim()) setValue(billValue(next));
              if (!category) setCategory(next.category_id ?? '');
              if (!payment) setPayment(next.payment_method ?? '');
              if (!account) setAccount(next.account_id ?? '');
              if (!cardId) setCardId(next.card_id ?? '');
            }}
          />
        )}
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
              if (
                next === 'despesa' &&
                payment === 'credito' &&
                item?.payment_method !== 'credito'
              )
                setPayment('');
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
            <Text style={s.label}>
              {credit ? 'Valor total (R$)' : 'Valor (R$)'}
            </Text>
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
        <Text style={s.label}>
          {income ? 'Forma de recebimento' : 'Forma de pagamento'}
        </Text>
        <Choices
          label="Forma de pagamento"
          items={
            edit && !income && item?.payment_method !== 'credito'
              ? paymentOptions.filter((p) => p.id !== 'credito')
              : paymentOptions
          }
          selected={payment}
          choose={(id) => {
            setPayment(id as Payment);
            setError('');
          }}
          disabled={busy}
        />
        {edit && !income && payment === 'credito' && (
          <Text style={s.hint}>
            Este lançamento bancário antigo permanece vinculado à conta. A
            edição não cria uma compra no cartão.
          </Text>
        )}
        {credit ? (
          <>
            <Text style={s.label}>Cartão de crédito</Text>
            {cardStatus === 'loading' ? (
              <Text style={s.hint}>Carregando cartões…</Text>
            ) : cardStatus === 'failed' ? (
              <Pressable accessibilityRole="button" onPress={reloadCards}>
                <Text style={s.link}>
                  Falha ao carregar cartões. Tentar novamente
                </Text>
              </Pressable>
            ) : cards.length ? (
              <Choices
                label="Cartão de crédito"
                items={cards}
                selected={cardId}
                choose={setCardId}
                disabled={busy}
              />
            ) : (
              <Text style={s.hint}>
                Cadastre ou reative um cartão para continuar.
              </Text>
            )}
            {!busy && (
              <Link href="/cartoes" style={s.link}>
                Gerenciar cartões
              </Link>
            )}
            <Text style={s.label}>Número de parcelas (1 para à vista)</Text>
            <TextInput
              {...field}
              accessibilityLabel="Número de parcelas"
              keyboardType="number-pad"
              maxLength={3}
              selectTextOnFocus
              value={parts}
              onChangeText={setParts}
            />
            <Text style={s.hint}>
              No dia do fechamento, a compra entra na próxima fatura. O saldo
              bancário não muda agora.
            </Text>
            {card && cardStatus === 'ready' && (
              <LimitPreview card={card} amount={total} />
            )}
            {!!rows.length && <Schedule rows={rows} />}
          </>
        ) : (
          <Selector
            label="Conta bancária"
            href="/contas-bancarias"
            list={accounts}
            selected={account}
            choose={setAccount}
            disabled={busy}
          />
        )}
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
          {credit && share !== null
            ? 'Responsável pelo reembolso'
            : 'Responsável (opcional)'}
        </Text>
        <TextInput
          {...field}
          accessibilityLabel="Responsável"
          value={responsible}
          onChangeText={setResponsible}
          placeholder="Nome da pessoa"
        />
        {credit && (
          <ReimbursementFields
            value={share}
            change={setShare}
            total={total}
            disabled={busy}
          />
        )}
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
            {busy
              ? 'Salvando…'
              : edit
                ? 'Salvar alterações'
                : bill
                  ? credit
                    ? 'Confirmar cobrança no cartão'
                    : 'Confirmar pagamento'
                  : credit
                    ? 'Registrar compra'
                    : 'Salvar ' + kind}
          </Text>
        </Pressable>
        {edit || settle ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={edit?.close ?? settle?.close}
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
