import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { supabase } from '../../services/supabase';
import {
  type Movement,
  MovementCards,
  historyColumns,
} from './TransactionList';
import type { EntryIndex } from './filters';
import type { Payment } from './entry';
import { theme } from '../../components/Screen';

export function HistoryPage({
  entries,
  reload,
}: {
  entries: EntryIndex[];
  reload: () => void;
}) {
  const [data, setData] = useState<Movement[]>();
  const [failed, setFailed] = useState(false);
  const ids = entries.map((row) => row.id).join(',');
  useEffect(() => {
    const client = supabase;
    if (!client || !ids) return;
    const controller = new AbortController();
    // Avoid a request for every keystroke in the description field.
    const timer = setTimeout(() => {
      const ordered = ids.split(',');
      client
        .from('movement_history')
        .select(historyColumns)
        .in('id', ordered)
        .abortSignal(controller.signal)
        .returns<Movement[]>()
        .then(({ data, error }) => {
          if (controller.signal.aborted) return;
          if (error || data.length !== ordered.length) {
            setFailed(true);
            return;
          }
          const order = new Map(ordered.map((id, i) => [id, i]));
          setData(data.sort((a, b) => order.get(a.id)! - order.get(b.id)!));
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ids]);
  if (!supabase)
    return (
      <MovementCards
        items={entries.map((row) => ({
          ...row,
          notes: null,
          responsible: null,
          payment_method: row.payment_method as Payment,
          accounts: row.account_id ? { name: row.account_id } : null,
          categories: row.category_id ? { name: row.category_id } : null,
        }))}
      />
    );
  if (failed)
    return (
      <Pressable accessibilityRole="button" onPress={reload}>
        <Text style={{ color: theme.accent, paddingVertical: 16 }}>
          Não foi possível ler os detalhes. Recarregar
        </Text>
      </Pressable>
    );
  if (!data)
    return <Text style={{ color: theme.muted }}>Carregando lançamentos…</Text>;
  if (
    data.some(
      (row, i) =>
        row.amount_cents !== entries[i].amount_cents ||
        row.reimbursement_cents !== entries[i].reimbursement_cents ||
        row.occurred_on !== entries[i].occurred_on,
    )
  )
    return (
      <Pressable accessibilityRole="button" onPress={reload}>
        <Text style={{ color: theme.accent }}>
          Histórico alterado. Atualizar
        </Text>
      </Pressable>
    );
  return <MovementCards items={data} />;
}
