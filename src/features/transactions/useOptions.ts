import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { supabase } from '../../services/supabase';
import type { Category } from '../categories/names';
export type Option = Category;

export function useOptions(table: 'accounts' | 'categories') {
  const [options, setOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    if (!supabase) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    const client = supabase;
    async function fetchOptions() {
      const read = (columns: string) =>
        client
          .from(table)
          .select(columns)
          .order('name')
          .abortSignal(controller.signal)
          .returns<Option[]>();
      let result = await read(
        table === 'categories' ? 'id,name,kind' : 'id,name',
      );
      // Manter cadastros antigos disponíveis até a migração do projeto remoto.
      const missing = table === 'categories' && result.error?.code === '42703';
      if (missing && !controller.signal.aborted) result = await read('id,name');
      const { data, error } = result;
      if (controller.signal.aborted) return;
      setLegacy(missing);
      setOptions(data ?? []);
      setFailed(!!error);
      setLoading(false);
    }
    void fetchOptions();
  }, [table]);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => activeRequest.current?.abort();
    }, [reload]),
  );

  return {
    options,
    legacy,
    loading,
    failed,
    reload,
  };
}
