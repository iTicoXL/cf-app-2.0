import { supabase } from '../../services/supabase';
import type { Goal, Contribution } from './progress';

async function readAll<T>(table: string, columns: string, signal: AbortSignal) {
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

export async function loadGoals(signal: AbortSignal) {
  const [goals, items] = await Promise.all([
    readAll<Goal>(
      'financial_goals',
      'id,name,target_cents,initial_cents,deadline,description,archived,removed',
      signal,
    ),
    readAll<Contribution>(
      'goal_contributions',
      'id,goal_id,amount_cents,contributed_on,account_id,withdrawal',
      signal,
    ),
  ]);
  const grouped = new Map<string, Contribution[]>();
  for (const item of items.sort((a, b) =>
    b.contributed_on.localeCompare(a.contributed_on),
  )) {
    const group = grouped.get(item.goal_id) ?? [];
    group.push(item);
    grouped.set(item.goal_id, group);
  }
  return goals
    .filter((g) => !g.removed)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((goal) => ({ goal, entries: grouped.get(goal.id) ?? [] }));
}

export async function saveGoal(
  values: Omit<Goal, 'id' | 'archived' | 'removed'>,
  id?: string,
) {
  if (!supabase) throw Error();
  const table = supabase.from('financial_goals');
  const { error } = await (
    id ? table.update(values).eq('id', id) : table.insert(values)
  )
    .select('id')
    .single();
  if (error) throw error;
}

export async function saveContribution(
  goal_id: string,
  amount_cents: number,
  contributed_on: string,
  account_id: string,
  withdrawal: boolean,
  id?: string,
) {
  if (!supabase) throw Error();
  const table = supabase.from('goal_contributions');
  const values = { amount_cents, contributed_on };
  const { error } = await (
    id
      ? table.update(values).eq('goal_id', goal_id).eq('id', id)
      : table.insert({ ...values, goal_id, account_id, withdrawal })
  )
    .select('id')
    .single();
  if (error) throw error;
}

export async function changeGoal(goal: Goal, remove: boolean) {
  if (!supabase) throw Error();
  const { error } = await supabase
    .from('financial_goals')
    .update(remove ? { removed: true } : { archived: !goal.archived })
    .eq('id', goal.id)
    .eq('archived', goal.archived)
    .select('id')
    .single();
  if (error) throw error;
}
export async function removeEntry(entry: Contribution) {
  if (!supabase) throw Error();
  const { error } = await supabase
    .from('goal_contributions')
    .delete()
    .eq('id', entry.id)
    .eq('amount_cents', entry.amount_cents)
    .select('id')
    .single();
  if (error) throw error;
}
