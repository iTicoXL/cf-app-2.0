import type { Card } from './card';

export function preparePurchase(input: {
  card?: Card;
  originalCardId?: string;
  description: string;
  total: number | null;
  date?: string;
  count: number;
  category: string;
  person: string;
  reimbursement?: number | null;
  notes: string;
}) {
  const { card, description, total, date, count, category, person, notes } =
    input;
  if (!card || (card.archived && input.originalCardId !== card.id))
    return { error: 'Selecione um cartão ativo.' };
  if (!description.trim()) return { error: 'Informe a descrição.' };
  if (!total || total < 1 || !Number.isSafeInteger(total))
    return { error: 'Informe um valor total positivo.' };
  if (!date) return { error: 'Confira a data da compra.' };
  if (!Number.isInteger(count) || count < 1 || count > 120 || count > total)
    return { error: 'Use de 1 a 120 parcelas de pelo menos um centavo cada.' };
  if (!category) return { error: 'Selecione uma categoria de despesa.' };
  const share = input.reimbursement;
  if (share !== undefined) {
    if (!person.trim())
      return { error: 'Informe quem deve fazer o reembolso.' };
    if (!share || !Number.isSafeInteger(share) || share < 0 || share > total)
      return {
        error: 'Informe um reembolso positivo até o valor total da compra.',
      };
  }
  if (person.trim().length > 100)
    return { error: 'Use até 100 caracteres para o responsável.' };
  return {
    record: {
      card_id: card.id,
      category_id: category,
      description: description.trim(),
      total_cents: total,
      purchased_on: date,
      installments: count,
      responsible: person.trim() || null,
      reimbursement_cents: share ?? 0,
      notes: notes.trim() || null,
      closing_day: card.closing_day,
      due_day: card.due_day,
    },
  };
}
