type Cycle = { closing_day: number; due_day: number };

export function schedule(
  card: Cycle,
  date: string,
  total: number,
  count: number,
) {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 120 ||
    total < count
  )
    return [];
  const [year, month] = date.split('-').map(Number);
  function at(offset: number, day: number) {
    const last = new Date(Date.UTC(year, month + offset, 0));
    last.setUTCDate(Math.min(day, last.getUTCDate()));
    return last.toISOString().slice(0, 10);
  }
  const first = date >= at(0, card.closing_day) ? 1 : 0;
  return Array.from({ length: count }, (_, i) => ({
    installment_no: i + 1,
    amount_cents: Math.floor(total / count) + (i < total % count ? 1 : 0),
    closes_on: at(first + i, card.closing_day),
    due_on: at(
      first + i + Number(card.due_day <= card.closing_day),
      card.due_day,
    ),
  }));
}
