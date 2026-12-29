// Parse Brazilian currency without floating-point multiplication.
export function parseCents(input: string): number | null {
  const match = /^(-?)(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(
    input.trim(),
  );
  if (!match) return null;
  const [, sign, whole, fraction = ''] = match;
  const cents = Number(
    sign + whole.replaceAll('.', '') + fraction.padEnd(2, '0'),
  );
  return Number.isSafeInteger(cents) ? cents : null;
}

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const formatCents = (value: number) => currency.format(value / 100);
