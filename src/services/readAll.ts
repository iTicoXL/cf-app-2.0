import { supabase } from './supabase';
export async function readAll<T>(
  table: string,
  columns: string,
  signal: AbortSignal,
) {
  if (!supabase) throw Error();
  const rows: T[] = [];
  while (true) {
    const { data, error, count } = await supabase
      .from(table)
      .select(columns, { count: 'exact' })
      .order('id')
      .range(rows.length, rows.length + 499)
      .abortSignal(signal)
      .returns<T[]>();
    if (error || !data || count === null) throw Error();
    rows.push(...data);
    if (rows.length >= count) return rows;
    if (!data.length) throw Error();
  }
}
