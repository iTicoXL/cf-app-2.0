import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { supabase } from '../../services/supabase';
import type { Category } from './names';

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    if (!supabase) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    supabase
      .from('categories')
      .select('id, name')
      .order('name')
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setCategories(data ?? []);
        setFailed(!!error);
        setLoading(false);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => activeRequest.current?.abort();
    }, [reload]),
  );

  return {
    categories,
    loading,
    failed,
    reload,
  };
}
