const two = (n: number) => String(n).padStart(2, '0');

export function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join('-');
}

export function displayDate(iso: string) {
  return iso.split('-').reverse().join('/');
}

export function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

export function dueDates(input: string, count: number) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!match || !Number.isInteger(count) || count < 1 || count > 120) return [];
  const [, day, month, year] = match;
  if (
    +year < 1000 ||
    +year > 9989 ||
    +month < 1 ||
    +month > 12 ||
    +day < 1 ||
    +day > new Date(Date.UTC(+year, +month, 0)).getUTCDate()
  )
    return [];
  // Anchor every occurrence to the original day, even after a short month.
  return Array.from({ length: count }, (_, offset) => {
    const last = new Date(Date.UTC(+year, +month + offset, 0));
    return (
      last.toISOString().slice(0, 7) +
      '-' +
      two(Math.min(+day, last.getUTCDate()))
    );
  });
}
