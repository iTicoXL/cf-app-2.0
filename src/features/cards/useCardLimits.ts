import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { supabase } from '../../services/supabase';
import type { Card } from './card';

export type CardLimit = Card & {
  used_cents: number;
  available_cents: number;
  current_cents: number;
  next_cents: number;
  closed_cents: number;
  current_close: string;
  next_close: string;
};

export function useCardLimits(enabled: boolean, includeArchived = false) {
  const [cards, setCards] = useState<CardLimit[]>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>(
    'loading',
  );
  const active = useRef<AbortController | null>(null);
  const reload = useCallback(() => {
    if (!enabled || !supabase) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setStatus('loading');
    let query = supabase.from('card_limits').select('*');
    if (!includeArchived) query = query.eq('archived', false);
    query
      .order('name')
      .abortSignal(controller.signal)
      .returns<CardLimit[]>()
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setCards(data ?? []);
        setStatus(error ? 'failed' : 'ready');
      });
  }, [enabled, includeArchived]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => active.current?.abort();
    }, [reload]),
  );
  return { cards, status, reload };
}
