import { Link, useFocusEffect } from 'expo-router';
import { useState, useCallback, useRef } from 'react';
import { View, Pressable, StyleSheet, Text } from 'react-native';
import { Screen, theme } from '../../components/Screen';
import { supabase } from '../../services/supabase';
import { formatCents } from '../../utils/money';
import { displayDate, shiftMonth, today } from '../../features/bills/dates';
import { useOptions } from '../../features/transactions/useOptions';
import { useHistory } from '../../features/transactions/useHistory';
import { optionsFor } from '../../features/categories/names';
import {
  calculateBudget,
  emptyBudget,
  copyRules,
  toggle,
  type Budget,
} from '../../features/planning/budget';
import { RuleEditor } from '../../features/planning/RuleEditor';

const columns = 'month_start,income_ids,rules,revision';
type MonthRow = Budget & { month_start: string };
function monthLabel(month: string) {
  const [year, m] = month.split('-').map(Number);
  const name = new Date(year, m - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  return name.charAt(0).toUpperCase() + name.slice(1);
}
function Button({
  label,
  onPress,
  primary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.button, primary && s.primary, disabled && { opacity: 0.5 }]}
    >
      <Text style={[s.link, primary && { color: theme.background }]}>
        {label}
      </Text>
    </Pressable>
  );
}
function Money({ title, value }: { title: string; value: number }) {
  return (
    <View style={s.row}>
      <Text style={s.info}>{title}</Text>
      <Text style={[s.value, value < 0 && s.error]}>{formatCents(value)}</Text>
    </View>
  );
}
export default function Planning() {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  if (!supabase)
    return (
      <Screen title="Planejamento">
        <Text style={s.info}>
          Entre com sua conta para criar o orçamento mensal.
        </Text>
      </Screen>
    );
  return <Monthly key={month} month={month} change={setMonth} />;
}

function Monthly({
  month,
  change,
}: {
  month: string;
  change: (m: string) => void;
}) {
  const start = month + '-01';
  const previous = shiftMonth(month, -1) + '-01';
  const to = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  )
    .toISOString()
    .slice(0, 10);
  const history = useHistory({ from: start, to });
  const categories = useOptions('categories');
  const options = optionsFor(categories.options, 'despesa');
  const [saved, setSaved] = useState<Budget>();
  const [last, setLast] = useState<Budget>();
  const [draft, setDraft] = useState<Budget>();
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<number>();
  const [prompt, setPrompt] = useState('');
  const controller = useRef<AbortController | null>(null);
  const read = useCallback(() => {
    if (!supabase) return;
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    supabase
      .from('monthly_budgets')
      .select(columns)
      .in('month_start', [start, previous])
      .abortSignal(ctrl.signal)
      .returns<MonthRow[]>()
      .then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        if (error) {
          setFailure(
            error.code === 'PGRST205'
              ? 'Aplique a migração do orçamento mensal no Supabase.'
              : 'Falha ao carregar o orçamento.',
          );
          return;
        }
        setFailure('');
        setSaved(data.find((r) => r.month_start === start) ?? emptyBudget);
        setLast(data.find((r) => r.month_start === previous));
      });
  }, [start, previous]);
  useFocusEffect(
    useCallback(() => {
      read();
      return () => controller.current?.abort();
    }, [read]),
  );
  function reload() {
    read();
    history.reload();
    categories.reload();
  }
  const budget = draft ?? saved ?? emptyBudget;
  const incomes = history.rows.filter(
    (row) =>
      row.amount_cents > 0 &&
      !row.id.startsWith('goal-') &&
      !row.id.startsWith('debt-'),
  );
  const available = options.map((c) => c.id);
  const validIncome = budget.income_ids.filter((id) =>
    incomes.some((row) => row.id === id),
  );
  const rules = budget.rules.map((r) => ({
    ...r,
    categories: r.categories.filter((id) => available.includes(id)),
  }));
  const stale =
    validIncome.length !== budget.income_ids.length ||
    rules.some(
      (r, i) => r.categories.length !== budget.rules[i].categories.length,
    );
  const current = { ...budget, income_ids: validIncome, rules };
  const summary = calculateBudget(current, history.rows);
  const conflict = draft && saved && draft.revision !== saved.revision;
  const ready =
    !!saved &&
    !failure &&
    history.status === 'ready' &&
    !categories.loading &&
    !categories.failed;
  const canSave =
    ready &&
    !conflict &&
    !!validIncome.length &&
    !!rules.length &&
    summary.free >= 0 &&
    Number.isSafeInteger(summary.income);
  function update(next: Budget) {
    setDraft(next);
    setError('');
    setMessage('');
    setPrompt('');
  }
  function switchTo(next: string) {
    if (next === month) return;
    if (draft) setPrompt(next);
    else change(next);
  }
  async function save() {
    if (!supabase || !canSave || busy) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const table = supabase.from('monthly_budgets');
      const body = { income_ids: validIncome, rules };
      const query = budget.revision
        ? table
            .update(body)
            .eq('month_start', start)
            .eq('revision', budget.revision)
        : table.insert({ ...body, month_start: start });
      const { data, error } = await query.select(columns).single();
      if (error || !data) {
        if (error?.code === '23505' || error?.code === 'PGRST116') {
          read();
          return setError(
            'O orçamento mudou em outra sessão. Recarregue para consultar a versão salva.',
          );
        }
        if (error?.code === '23514') {
          reload();
          return setError(
            'Confira a renda, os destinos e as categorias atualizadas antes de salvar.',
          );
        }
        throw error;
      }
      setSaved(data);
      setDraft(undefined);
      setMessage('Orçamento salvo para ' + monthLabel(month) + '.');
      history.reload();
    } catch {
      setError(
        'Não foi possível confirmar a gravação. Recarregue para conferir antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (edit !== undefined)
    return (
      <Screen key="editor" title={monthLabel(month)}>
        <RuleEditor
          initial={rules[edit]}
          categories={options}
          others={rules.filter((_, i) => i !== edit)}
          cancel={() => setEdit(undefined)}
          save={(r) => {
            const next = [...rules];
            next[edit] = r;
            update({ ...current, rules: next });
            setEdit(undefined);
          }}
        />
      </Screen>
    );
  if (prompt)
    return (
      <Screen key="confirm" title={monthLabel(month)}>
        <View style={s.card}>
          <Text style={s.text}>
            {prompt === 'copy'
              ? 'Substituir os destinos pelas regras do mês anterior? As receitas selecionadas serão mantidas.'
              : prompt === 'discard'
                ? 'Descartar as alterações e recuperar o orçamento salvo?'
                : 'Descartar as alterações e abrir ' + monthLabel(prompt) + '?'}
          </Text>
          <Button
            label={
              prompt === 'copy' ? 'Copiar destinos' : 'Descartar alterações'
            }
            onPress={() => {
              if (prompt === 'copy' && last) {
                update(copyRules(current, last, available));
                setMessage(
                  'Regras copiadas. Confira as categorias e salve o orçamento.',
                );
              } else if (prompt === 'discard') {
                setDraft(undefined);
                setError('');
                setMessage('');
                setPrompt('');
                reload();
              } else change(prompt);
            }}
          />
          <Button label="Cancelar" onPress={() => setPrompt('')} />
        </View>
      </Screen>
    );
  return (
    <Screen key="overview" title="Planejamento">
      <View style={s.gap}>
        <Link href="/objetivos" style={[s.link, s.button]}>
          Objetivos e metas financeiras →
        </Link>
        <Link href="/dividas" style={[s.link, s.button]}>
          Dívidas e valores a receber →
        </Link>
        <Text style={s.title}>Orçamento mensal</Text>
        <View style={s.row}>
          <Button
            label="‹ Anterior"
            disabled={busy}
            onPress={() => switchTo(shiftMonth(month, -1))}
          />
          <Button
            label="Próximo ›"
            disabled={busy}
            onPress={() => switchTo(shiftMonth(month, 1))}
          />
        </View>
        <Text style={s.title}>{monthLabel(month)}</Text>

        {failure || history.status === 'failed' || categories.failed ? (
          <View style={s.card}>
            <Text style={s.error}>
              {failure || 'Falha ao carregar movimentações ou categorias.'}
            </Text>
            <Button label="Tentar novamente" onPress={reload} />
          </View>
        ) : !ready ? (
          <Text style={s.info}>Carregando orçamento…</Text>
        ) : (
          <>
            <View style={s.card}>
              <Text style={s.info}>
                {summary.free < 0
                  ? 'Excesso sobre a renda'
                  : 'Livre para distribuir'}
              </Text>
              <Text style={[s.total, summary.free < 0 && s.error]}>
                {formatCents(Math.abs(summary.free))}
              </Text>
              <Money title="Renda selecionada" value={summary.income} />
              <Money title="Planejado" value={summary.planned} />
              <Money title="Gastos pessoais no mês" value={summary.spent} />
              <Money title="Gastos sem destino" value={summary.unassigned} />
              <Text style={s.info}>
                O valor livre considera o planejamento. Distribuir a renda não
                movimenta suas contas.
              </Text>
            </View>
            {!!message && (
              <Text accessibilityLiveRegion="polite" style={s.good}>
                {message}
              </Text>
            )}
            {(draft || stale) && (
              <Text style={s.warning}>
                {stale
                  ? 'Há receitas ou categorias indisponíveis. Revise a distribuição antes de salvar.'
                  : 'Alterações ainda não salvas.'}
              </Text>
            )}
            {conflict && (
              <Text style={s.error}>
                O orçamento foi alterado em outra sessão. Descarte o rascunho
                para carregar a versão salva.
              </Text>
            )}
            <Text style={s.title}>Receitas do mês</Text>
            {!incomes.length ? (
              <Link
                href={{ pathname: '/atalhos', params: { tipo: 'receita' } }}
                style={s.link}
              >
                Nenhuma receita neste mês. Cadastrar receita
              </Link>
            ) : (
              incomes.map((row) => {
                const checked = validIncome.includes(row.id);
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    disabled={busy}
                    style={[s.income, checked && s.selected]}
                    onPress={() =>
                      update({
                        ...current,
                        income_ids: toggle(validIncome, row.id),
                      })
                    }
                  >
                    <Text style={s.text}>
                      {checked ? '☑' : '☐'} {row.description}
                    </Text>
                    <Text style={s.info}>
                      {displayDate(row.occurred_on)} ·{' '}
                      {formatCents(row.amount_cents)}
                    </Text>
                  </Pressable>
                );
              })
            )}
            <Text style={s.title}>Destinos</Text>
            <Text style={s.info}>
              Os percentuais usam toda a renda selecionada. O realizado inclui
              sua parte nas compras no crédito pela data da compra.
            </Text>
            {last && (
              <Button
                label="Copiar regras do mês anterior"
                disabled={busy}
                onPress={() => setPrompt('copy')}
              />
            )}
            {!rules.length && (
              <Text style={s.info}>
                Adicione destinos como contas, reserva ou uso pessoal.
              </Text>
            )}
            {rules.map((r, i) => {
              const line = summary.destinations[i];
              const exceeded = line.remaining < 0;
              return (
                <View key={r.name} style={s.card}>
                  <Text style={s.title}>{r.name}</Text>
                  <Text style={s.info}>
                    {r.mode === 'fixed' ? 'Fixo' : 'Percentual'}
                    {line.share !== null
                      ? ' · ' +
                        line.share.toLocaleString('pt-BR', {
                          maximumFractionDigits: 2,
                        }) +
                        '% da renda'
                      : ''}
                  </Text>
                  <Money title="Planejado" value={line.amount} />
                  {r.categories.length ? (
                    <>
                      <Text style={s.info}>
                        {options
                          .filter((c) => r.categories.includes(c.id))
                          .map((c) => c.name)
                          .join(' · ')}
                      </Text>
                      <View style={s.track}>
                        <View
                          style={{
                            height: 7,
                            backgroundColor: exceeded ? '#FFADA9' : '#72DEBC',
                            width: `${line.amount ? Math.min(100, (100 * line.actual) / line.amount) : line.actual ? 100 : 0}%`,
                          }}
                        />
                      </View>
                      <Money title="Realizado" value={line.actual} />
                      {exceeded ? (
                        <Text style={s.error}>
                          Limite excedido em {formatCents(-line.remaining)}
                        </Text>
                      ) : (
                        <Money title="Restante" value={line.remaining} />
                      )}
                    </>
                  ) : (
                    <Text style={s.info}>
                      Sem categorias vinculadas. Apenas planejamento.
                    </Text>
                  )}
                  <View style={s.row}>
                    <Button
                      label="Editar"
                      disabled={busy}
                      onPress={() => setEdit(i)}
                    />
                    <Button
                      label="Remover"
                      disabled={busy}
                      onPress={() =>
                        update({
                          ...current,
                          rules: rules.filter((_, index) => i !== index),
                        })
                      }
                    />
                  </View>
                </View>
              );
            })}
            <Button
              label="+ Adicionar destino"
              disabled={busy}
              onPress={() => setEdit(rules.length)}
            />
            {summary.free < 0 && (
              <Text accessibilityRole="alert" style={s.error}>
                Reduza o planejamento em {formatCents(-summary.free)} ou
                selecione mais receitas.
              </Text>
            )}
            {!validIncome.length && (
              <Text style={s.info}>
                Selecione pelo menos uma receita para salvar.
              </Text>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            <Button
              label={busy ? 'Salvando…' : 'Salvar orçamento'}
              primary
              disabled={!canSave || busy || !!prompt || (!draft && !stale)}
              onPress={save}
            />
            {(draft || stale) && (
              <Button
                label="Descartar alterações"
                disabled={busy}
                onPress={() => setPrompt('discard')}
              />
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  gap: { gap: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: { backgroundColor: theme.card, borderRadius: 16, padding: 16, gap: 10 },
  title: { color: 'white', fontWeight: 'bold', fontSize: 20 },
  total: { fontWeight: 'bold', fontSize: 28, color: '#72DEBC' },
  value: { color: 'white', fontWeight: '600', fontSize: 16 },
  text: { color: 'white', fontSize: 16 },
  info: { color: theme.muted, fontSize: 15, lineHeight: 21 },
  error: { color: '#FFADA9', fontSize: 16 },
  warning: { color: '#FFD086' },
  good: { color: '#72DEBC' },
  button: {
    minHeight: 46,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#43607F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primary: { backgroundColor: theme.accent },
  link: {
    fontWeight: 'bold',
    color: theme.accent,
    textAlign: 'center',
    paddingVertical: 4,
  },
  income: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    gap: 5,
    borderWidth: 1,
    borderColor: '#344C68',
  },
  selected: { borderColor: theme.accent, backgroundColor: '#213D60' },
  track: {
    height: 7,
    borderRadius: 5,
    backgroundColor: '#405674',
    overflow: 'hidden',
  },
});
