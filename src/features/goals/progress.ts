export type Goal = {
  id: string;
  name: string;
  description: string | null;
  archived: boolean;
  removed: boolean;
  initial_cents: number;
  target_cents: number;
  deadline: string | null;
};
export type Contribution = {
  id: string;
  goal_id: string;
  account_id: string | null;
  withdrawal: boolean;
  amount_cents: number;
  contributed_on: string;
};
export const limit = 999999999999;

export function progress(goal: Goal, entries: Contribution[], today: string) {
  const saved = entries.reduce(
    (sum, item) =>
      sum + (item.withdrawal ? -item.amount_cents : item.amount_cents),
    goal.initial_cents,
  );
  const remaining = Math.max(0, goal.target_cents - saved);
  const percent =
    remaining === 0 ? 100 : Math.floor((saved * 1000) / goal.target_cents) / 10;
  const status = !remaining
    ? 'Meta atingida'
    : goal.deadline && goal.deadline < today
      ? 'Prazo vencido'
      : 'Em andamento';
  return { saved, remaining, percent, status };
}
