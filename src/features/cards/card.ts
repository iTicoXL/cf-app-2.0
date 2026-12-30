export function prepareCard(
  name: string,
  bank: string,
  limit: number | null,
  closing: string,
  due: string,
) {
  const clean = (text: string) =>
    text.trim().replace(/\s+/g, ' ').normalize('NFC');
  const day = (value: string) => /^(0?[1-9]|[12]\d|3[01])$/.test(value.trim());
  if (!clean(name) || clean(name).length > 100)
    return { error: 'Informe um nome para o cartão com até 100 caracteres.' };
  if (!clean(bank) || clean(bank).length > 100)
    return { error: 'Informe o banco emissor com até 100 caracteres.' };
  if (!limit || !Number.isSafeInteger(limit) || limit < 0)
    return { error: 'Informe um limite positivo, como 2.500,00.' };
  if (!day(closing))
    return { error: 'O dia de fechamento deve estar entre 1 e 31.' };
  if (!day(due))
    return { error: 'O dia de vencimento deve estar entre 1 e 31.' };
  return {
    record: {
      name: clean(name),
      bank_name: clean(bank),
      limit_cents: limit,
      closing_day: Number(closing),
      due_day: Number(due),
    },
  };
}

export type Card = NonNullable<ReturnType<typeof prepareCard>['record']> & {
  id: string;
  archived: boolean;
};

export function cardDraft(card: Card) {
  const cents = String(card.limit_cents).padStart(3, '0');
  return {
    name: card.name,
    bank: card.bank_name,
    limit: cents.slice(0, -2) + ',' + cents.slice(-2),
    closing: String(card.closing_day),
    due: String(card.due_day),
  };
}
