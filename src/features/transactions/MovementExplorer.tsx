import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../../components/Screen';
import { supabase } from '../../services/supabase';
import { formatCents, parseCents } from '../../utils/money';
import { displayDate, dueDates, today } from '../bills/dates';
import { methods } from './entry';
import {
  filterEntries,
  initialFilters,
  intervalFor,
  orderEntries,
  pageOf,
  pageSize,
  periods,
  sorts,
  types,
  validateDates,
  validateAmounts,
  type Filters,
  type Interval,
  type Period,
  type Sort,
} from './filters';
import { useHistory } from './useHistory';
import { useOptions } from './useOptions';
import { HistoryPage } from './HistoryPage';

function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={s.wrap}
    >
      {(Object.keys(options) as T[]).map((key) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityState={{ checked: key === value }}
          style={[s.chip, key === value && s.active]}
          onPress={() => onChange(key)}
        >
          <Text style={key === value ? s.selected : s.text}>
            {options[key]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text style={s.link}>{title}</Text>
    </Pressable>
  );
}

function RangeInputs({
  dates = false,
  a,
  b,
  setA,
  setB,
}: {
  dates?: boolean;
  a: string;
  b: string;
  setA: (v: string) => void;
  setB: (v: string) => void;
}) {
  function field(label: string, text: string, set: (v: string) => void) {
    return (
      <View style={s.half}>
        <Text style={s.text}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          value={text}
          style={s.input}
          keyboardType={dates ? 'number-pad' : 'decimal-pad'}
          placeholder={dates ? 'DD/MM/AAAA' : 'Sem limite'}
          placeholderTextColor="#98ABC5"
          maxLength={dates ? 10 : 22}
          selectTextOnFocus
          onChangeText={(v) =>
            set(
              dates
                ? v
                    .replace(/\D/g, '')
                    .slice(0, 8)
                    .replace(/^(\d{2})(\d)/, '$1/$2')
                    .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2')
                : v,
            )
          }
        />
      </View>
    );
  }
  return (
    <View style={s.wrap}>
      {field(dates ? 'De' : 'Mínimo (R$)', a, setA)}
      {field(dates ? 'Até' : 'Máximo (R$)', b, setB)}
    </View>
  );
}

function DateRange({
  initial,
  apply,
  cancel,
}: {
  initial: Interval;
  apply: (range: Interval) => void;
  cancel: () => void;
}) {
  const [start, setStart] = useState(displayDate(initial.from));
  const [end, setEnd] = useState(displayDate(initial.to));
  const [error, setError] = useState('');
  function confirm() {
    const from = dueDates(start, 1)[0];
    const to = dueDates(end, 1)[0];
    const message = validateDates(from, to);
    if (message) return setError(message);
    apply({ from, to });
  }
  return (
    <View style={s.panel}>
      <RangeInputs dates a={start} b={end} setA={setStart} setB={setEnd} />
      <Text style={s.text}>
        Para consultar um dia, repita a data nos dois campos.
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <View style={s.row}>
        <Button title="Cancelar" onPress={cancel} />
        <Button title="Aplicar período" onPress={confirm} />
      </View>
    </View>
  );
}

function Advanced({
  initial,
  apply,
  cancel,
  demoCategories,
}: {
  initial: Filters;
  apply: (patch: Partial<Filters>) => void;
  cancel: () => void;
  demoCategories: string[];
}) {
  const categories = useOptions('categories');
  const accounts = useOptions('accounts');
  const [category, setCategory] = useState(initial.category);
  const [account, setAccount] = useState(initial.account);
  const [method, setMethod] = useState(initial.method);
  const money = (cents: number | null) =>
    cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
  const [low, setLow] = useState(money(initial.min));
  const [high, setHigh] = useState(money(initial.max));
  const [error, setError] = useState('');
  function confirm() {
    const min = parseCents(low),
      max = parseCents(high);
    if ((low.trim() && min === null) || (high.trim() && max === null))
      return setError('Confira os valores. Use vírgula para os centavos.');
    const message = validateAmounts(min, max);
    if (message) return setError(message);
    apply({ min, max, account, category, method });
  }
  function options(
    label: string,
    list: ReturnType<typeof useOptions>,
    value: string,
    set: (v: string) => void,
  ) {
    if (list.failed)
      return (
        <Button
          title={'Recarregar ' + label.toLowerCase()}
          onPress={list.reload}
        />
      );
    if (supabase && list.loading)
      return <Text style={s.text}>Carregando…</Text>;
    const choices: Record<string, string> = { '': 'Todas' };
    if (label === 'Categoria') choices.none = 'Sem categoria';
    if (!supabase)
      for (const name of label === 'Categoria'
        ? demoCategories
        : ['Conta exemplo'])
        choices[name] = name;
    for (const item of list.options) choices[item.id] = item.name;
    return (
      <Choices label={label} options={choices} value={value} onChange={set} />
    );
  }
  return (
    <View style={s.panel}>
      <Text style={s.heading}>Categoria</Text>
      {options('Categoria', categories, category, setCategory)}
      <Text style={s.heading}>Conta bancária</Text>
      {options('Conta bancária', accounts, account, setAccount)}
      <Text style={s.heading}>Forma de pagamento</Text>
      <Choices
        label="Forma de pagamento"
        options={{ '': 'Todas', ...methods }}
        value={method}
        onChange={setMethod}
      />
      <RangeInputs a={low} b={high} setA={setLow} setB={setHigh} />
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <View style={s.row}>
        <Button title="Cancelar" onPress={cancel} />
        <Button title="Aplicar filtros" onPress={confirm} />
      </View>
    </View>
  );
}

export function MovementExplorer() {
  const [day, setDay] = useState(today);
  const [filters, setFilters] = useState(initialFilters);
  const [period, setPeriod] = useState<Period>('all');
  const [custom, setCustom] = useState({ from: day, to: day });
  const [sort, setSort] = useState<Sort>('recent');
  const [panel, setPanel] = useState<'dates' | 'advanced' | 'sort' | null>(
    null,
  );
  const [page, setPage] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setDay(today());
      setPage(0);
    }, []),
  );
  const interval = useMemo(
    () => intervalFor(period, day, custom),
    [period, day, custom],
  );
  const { rows, status, reload: refresh } = useHistory(interval);
  function reload() {
    setPage(0);
    setDay(today());
    refresh();
  }
  const result = useMemo(
    () => filterEntries(rows, filters, interval),
    [rows, filters, interval],
  );
  const ordered = useMemo(
    () => orderEntries(result.matches, sort),
    [result.matches, sort],
  );
  const visible = pageOf(ordered, page);
  const pageCount = Math.ceil(ordered.length / pageSize);
  const extra = [
    filters.category,
    filters.account,
    filters.method,
    filters.min,
    filters.max,
  ].filter((v) => v !== '' && v !== null).length;
  const dirty =
    extra > 0 ||
    filters.type !== 'all' ||
    !!filters.search ||
    period !== 'all' ||
    sort !== 'recent';
  function update(patch: Partial<Filters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(0);
    setPanel(null);
  }
  function reset() {
    setFilters(initialFilters);
    setSort('recent');
    setPage(0);
    setPeriod('all');
    setPanel(null);
    setCustom({ from: day, to: day });
  }
  return (
    <View style={s.layout}>
      <Choices
        label="Tipo de movimentação"
        options={types}
        value={filters.type}
        onChange={(type) => update({ type })}
      />
      <Choices
        label="Período"
        options={periods}
        value={period}
        onChange={(key) => {
          if (key === 'custom') {
            setPanel('dates');
            return;
          }
          setPeriod(key);
          setPage(0);
          setPanel(null);
        }}
      />
      {panel === 'dates' && (
        <DateRange
          initial={custom}
          cancel={() => setPanel(null)}
          apply={(dates) => {
            setCustom(dates);
            setPeriod('custom');
            setPage(0);
            setPanel(null);
          }}
        />
      )}
      <TextInput
        accessibilityLabel="Buscar por descrição"
        placeholder="Buscar por descrição"
        placeholderTextColor="#98ABC5"
        style={s.input}
        autoCorrect={false}
        value={filters.search}
        onChangeText={(search) => update({ search })}
      />
      <View style={s.row}>
        <Button
          title={extra ? 'Filtros (' + extra + ')' : 'Mais filtros'}
          onPress={() => setPanel(panel === 'advanced' ? null : 'advanced')}
        />
        <Button
          title={'↕ ' + sorts[sort]}
          onPress={() => setPanel(panel === 'sort' ? null : 'sort')}
        />
        {dirty && <Button title="Limpar" onPress={reset} />}
      </View>
      {panel === 'advanced' && (
        <Advanced
          initial={filters}
          apply={update}
          cancel={() => setPanel(null)}
          demoCategories={
            supabase
              ? []
              : [...new Set(rows.map((row) => row.category_id ?? ''))]
          }
        />
      )}
      {panel === 'sort' && (
        <Choices
          label="Ordenação"
          options={sorts}
          value={sort}
          onChange={(key) => {
            setSort(key);
            setPage(0);
            setPanel(null);
          }}
        />
      )}
      {status === 'loading' ? (
        <Text style={s.text}>Carregando movimentações…</Text>
      ) : status === 'failed' ? (
        <Button title="Falha ao carregar. Tentar novamente" onPress={reload} />
      ) : (
        <>
          <View style={s.panel} accessibilityLiveRegion="polite">
            <Text style={s.text}>
              {interval.from
                ? displayDate(interval.from) + ' a ' + displayDate(interval.to)
                : 'Todo o período'}
            </Text>
            {filters.type === 'goals' || filters.type === 'debts' ? (
              <>
                <Text style={s.heading}>Efeito na conta bancária</Text>
                <Text style={s.balance}>
                  {formatCents(
                    filters.type === 'debts'
                      ? result.debtIn - result.debtOut
                      : result.withdrawals - result.deposits,
                  )}
                </Text>
              </>
            ) : (
              <>
                <Text style={s.heading}>Resultado do período</Text>
                <Text style={[s.balance, result.balance < 0 && s.error]}>
                  {formatCents(result.balance)}
                </Text>
                <View style={s.wrap}>
                  <View style={s.half}>
                    <Text style={s.text}>Receitas</Text>
                    <Text style={[s.amount, { color: '#72DEBC' }]}>
                      {formatCents(result.income)}
                    </Text>
                  </View>
                  <View style={s.half}>
                    <Text style={s.text}>Despesas pessoais</Text>
                    <Text style={[s.amount, s.error]}>
                      {formatCents(result.expenses)}
                    </Text>
                  </View>
                </View>
              </>
            )}
            {(result.debtIn > 0 || result.debtOut > 0) && (
              <>
                <Text style={s.text}>
                  Dívidas e recebimentos · Entradas {formatCents(result.debtIn)}{' '}
                  · Saídas {formatCents(result.debtOut)}
                </Text>
                <Text style={s.text}>
                  Esses valores alteram o saldo bancário e ficam fora das
                  receitas e despesas.
                </Text>
              </>
            )}
            {(result.deposits > 0 || result.withdrawals > 0) && (
              <>
                <Text style={s.text}>
                  Aportes · {formatCents(result.deposits)}
                </Text>
                <Text style={s.text}>
                  Resgates · {formatCents(result.withdrawals)}
                </Text>
                <Text style={s.text}>
                  Transferências de objetivos ficam fora das receitas e
                  despesas.
                </Text>
              </>
            )}
            {!!result.thirdParty && (
              <Text style={s.text}>
                Parte de terceiros · {formatCents(result.thirdParty)} fora das
                despesas pessoais
              </Text>
            )}
            {result.matches.some((row) => row.account_id === null) && (
              <Text style={s.text}>
                O resultado considera sua parte na data da compra. A fatura
                inclui o valor integral.
              </Text>
            )}
          </View>
          <View style={s.row}>
            <Text style={s.heading}>
              {ordered.length === 1
                ? '1 movimentação'
                : ordered.length + ' movimentações'}
            </Text>
            <Button title="Atualizar" onPress={reload} />
          </View>
          {pageCount > 1 && (
            <View style={s.row}>
              {page > 0 ? (
                <Button title="‹ Anterior" onPress={() => setPage(page - 1)} />
              ) : (
                <View />
              )}
              <Text style={s.text}>
                {page + 1} de {pageCount}
              </Text>
              {page < pageCount - 1 ? (
                <Button title="Próxima ›" onPress={() => setPage(page + 1)} />
              ) : (
                <View />
              )}
            </View>
          )}
          {!ordered.length ? (
            <Text style={s.text}>
              {dirty
                ? 'Nenhum lançamento corresponde aos filtros.'
                : 'Nenhuma movimentação registrada.'}
            </Text>
          ) : (
            <View>
              <HistoryPage
                key={JSON.stringify(visible.map((item) => item.id))}
                entries={visible}
                reload={reload}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  layout: { gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: 10,
  },
  half: { flexGrow: 1, flexBasis: 124, gap: 5 },
  panel: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  chip: {
    flexGrow: 1,
    backgroundColor: '#243956',
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  active: { backgroundColor: theme.accent },
  selected: { fontWeight: 'bold', color: theme.background },
  input: {
    borderRadius: 12,
    borderColor: '#435A76',
    borderWidth: 1,
    color: 'white',
    padding: 12,
    fontSize: 16,
    backgroundColor: theme.background,
  },
  link: {
    fontWeight: '600',
    color: theme.accent,
    paddingVertical: 14,
    fontSize: 15,
  },
  text: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  heading: { color: 'white', fontWeight: '600', fontSize: 16 },
  balance: { fontSize: 29, fontWeight: 'bold', color: 'white' },
  amount: { fontWeight: 'bold', fontSize: 17 },
  error: { color: '#FFADA9' },
});
