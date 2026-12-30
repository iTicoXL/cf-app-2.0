export type Rule = {
  name: string;
  mode: 'fixed' | 'percent';
  value: number;
  categories: string[];
};
export type Budget = { income_ids: string[]; rules: Rule[]; revision: number };
type Entry = {
  id: string;
  amount_cents: number;
  category_id: string | null;
  reimbursement_cents?: number;
};

export const emptyBudget: Budget = { income_ids: [], rules: [], revision: 0 };

export function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

export function copyRules(
  budget: Budget,
  previous: Budget,
  available: string[],
) {
  return {
    ...budget,
    rules: previous.rules.map((rule) => ({
      ...rule,
      categories: rule.categories.filter((id) => available.includes(id)),
    })),
  };
}

export function ruleError(rule: Rule, otherRules: Rule[]) {
  const name = rule.name.trim().toLocaleLowerCase('pt-BR');
  if (!name || name.length > 80) return 'Informe um nome de até 80 caracteres.';
  if (otherRules.some((r) => r.name.trim().toLocaleLowerCase('pt-BR') === name))
    return 'Já existe um destino com esse nome.';
  if (!Number.isSafeInteger(rule.value) || rule.value <= 0)
    return 'Informe um valor positivo, com até duas casas decimais.';
  if (rule.mode === 'percent' && rule.value > 10000)
    return 'O percentual não pode ultrapassar 100%.';
  if (
    otherRules.some((r) =>
      r.categories.some((id) => rule.categories.includes(id)),
    )
  )
    return 'Uma categoria já pertence a outro destino.';
  return '';
}

// Multiplicar só o resto evita perder centavos em bases grandes.
function percent(base: number, points: number) {
  return (
    Math.floor(base / 10000) * points +
    Math.round(((base % 10000) * points) / 10000)
  );
}

export function calculateBudget(budget: Budget, entries: Entry[]) {
  const selected = new Set(budget.income_ids);
  const owners = new Map<string, number>();
  const actual = budget.rules.map(() => 0);
  budget.rules.forEach((rule, index) =>
    rule.categories.forEach((id) => owners.set(id, index)),
  );
  let income = 0,
    unassigned = 0;
  for (const entry of entries) {
    if (entry.id.startsWith('goal-') || entry.id.startsWith('debt-')) continue;
    if (entry.amount_cents > 0) {
      if (selected.delete(entry.id)) income += entry.amount_cents;
      continue;
    }
    const personal = -entry.amount_cents - (entry.reimbursement_cents ?? 0);
    const index = entry.category_id ? owners.get(entry.category_id) : undefined;
    if (index === undefined) unassigned += personal;
    else actual[index] += personal;
  }
  let planned = 0;
  const destinations = budget.rules.map((rule, index) => {
    const amount =
      rule.mode === 'fixed' ? rule.value : percent(income, rule.value);
    planned += amount;
    return {
      amount,
      actual: actual[index],
      remaining: amount - actual[index],
      share:
        rule.mode === 'percent'
          ? rule.value / 100
          : income
            ? (amount / income) * 100
            : null,
    };
  });
  return {
    income,
    planned,
    free: income - planned,
    destinations,
    unassigned,
    spent: actual.reduce((a, b) => a + b, unassigned),
    missing: selected.size,
  };
}
