import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { supabase } from '../../services/supabase';
import { transactions } from './demo';
import type { EntryIndex, Interval } from './filters';
import { today } from '../bills/dates';

function demoRows(day: string): EntryIndex[] {
  return transactions.map((item, i) => {
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - i);
    return {
      id: String(i),
      description: item.name,
      occurred_on: date.toISOString().slice(0, 10),
      amount_cents: item.amount,
      category_id: item.category,
      account_id: 'Conta exemplo',
      payment_method: 'pix',
    };
  });
}

// Fetch only the fields used in filtering and totals, within the requested dates.
// Follow the actual server page size even if it is below the requested batch size.
export function useHistory({ from, to }: Interval) {
  const [rows, setRows] = useState<EntryIndex[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  const active = useRef<AbortController | null>(null);
  const reload = useCallback(() => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    const current = today();
    async function read() {
      if (!supabase) return demoRows(current);
      const result: EntryIndex[] = [];
      let total: number | undefined;
      do {
        const start = result.length;
        let query = supabase
          .from('movement_history')
          .select(
            'id,description,occurred_on,amount_cents,category_id,account_id,payment_method,reimbursement_cents',
            start === 0 ? { count: 'exact' } : {},
          );
        if (from) query = query.gte('occurred_on', from);
        if (to) query = query.lte('occurred_on', to);
        const { data, error, count } = await query
          .order('occurred_on', { ascending: false })
          .order('id')
          .range(start, start + 499)
          .abortSignal(signal)
          .returns<EntryIndex[]>();
        if (error || !data || signal.aborted) throw error;
        if (!start) {
          if (count === null) throw new Error('Contagem indisponível');
          total = count;
        }
        if (!data.length && start) throw new Error('Histórico alterado');
        result.push(...data);
      } while (result.length < (total ?? 0));
      if (
        result.length !== total ||
        new Set(result.map((item) => item.id)).size !== total
      )
        throw new Error('Histórico alterado');
      return result;
    }
    setStatus('loading');
    read()
      .then((data) => {
        if (signal.aborted) return;
        setRows(data);
        setStatus('ready');
      })
      .catch(() => {
        if (!signal.aborted) setStatus('failed');
      });
  }, [from, to]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => active.current?.abort();
    }, [reload]),
  );
  return { rows, status, reload };
}
