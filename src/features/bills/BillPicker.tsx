import { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { supabase } from '../../services/supabase';
import { theme } from '../../components/Screen';
import { formatCents } from '../../utils/money';
import { displayDate, shiftMonth, today } from './dates';
import { billColumns, type Bill } from './links';

export function BillPicker({
  bill,
  choose,
  disabled,
  locked = false,
}: {
  bill: Bill | null;
  choose: (b: Bill | null) => void;
  disabled: boolean;
  locked?: boolean;
}) {
  const [expanded, expand] = useState(false);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [items, setItems] = useState<Bill[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, retry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (expanded) retry((n) => n + 1);
    }, [expanded]),
  );
  useEffect(() => {
    const client = supabase;
    if (!client || !expanded || !attempt) return;
    const ctrl = new AbortController();
    async function load() {
      if (!client) return;
      const from = month + '-01';
      const result = await client
        .rpc('ensure_bill_month', { p_month: from })
        .abortSignal(ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (result.error) return setState('failed');
      const { data, error } = await client
        .from('bills')
        .select(billColumns)
        .is('paid_on', null)
        .gte('due_on', from)
        .lt('due_on', shiftMonth(month, 1) + '-01')
        .order('due_on')
        .order('name')
        .abortSignal(ctrl.signal)
        .returns<Bill[]>();
      if (ctrl.signal.aborted) return;
      setItems(data ?? []);
      setState(error ? 'failed' : 'ready');
    }
    void load();
    return () => ctrl.abort();
  }, [month, expanded, attempt]);
  function action(title: string, run: () => void) {
    return (
      <Pressable accessibilityRole="button" disabled={disabled} onPress={run}>
        <Text style={s.link}>{title}</Text>
      </Pressable>
    );
  }
  function move(n: number) {
    setState('loading');
    setMonth(shiftMonth(month, n));
  }
  if (bill)
    return (
      <View style={s.box}>
        <Text style={s.title}>Baixa de {bill.name}</Text>
        <Text style={s.text}>
          Vence em {displayDate(bill.due_on)} · Previsto{' '}
          {formatCents(bill.amount_cents)}
        </Text>
        <Text style={s.text}>
          Confira o valor e a data efetivos. Salvar dá baixa apenas neste
          vencimento.
        </Text>
        {!locked && action('Remover vínculo', () => choose(null))}
      </View>
    );
  return (
    <View style={s.box}>
      {action(
        expanded ? 'Fechar lista' : 'Vincular a uma conta pendente',
        () => {
          setState('loading');
          expand(!expanded);
        },
      )}
      {expanded && (
        <>
          <View style={s.row}>
            {action('‹ Anterior', () => move(-1))}
            <Text style={s.title}>{month.split('-').reverse().join('/')}</Text>
            {action('Próximo ›', () => move(1))}
          </View>
          {state === 'failed' ? (
            action('Falha ao carregar. Tentar novamente', () =>
              retry((n) => n + 1),
            )
          ) : state === 'loading' ? (
            <Text style={s.text}>Carregando…</Text>
          ) : !items.length ? (
            <Text style={s.text}>Nenhuma pendência neste mês.</Text>
          ) : (
            items.map((b) => (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                disabled={disabled}
                onPress={() => {
                  expand(false);
                  choose(b);
                }}
              >
                <Text style={s.link}>
                  {b.name} · {displayDate(b.due_on)} ·{' '}
                  {formatCents(b.amount_cents)}
                </Text>
              </Pressable>
            ))
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  box: {
    backgroundColor: theme.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  link: { color: theme.accent, paddingVertical: 12, fontWeight: '600' },
  title: { color: 'white', fontWeight: 'bold' },
  text: { color: theme.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
});
