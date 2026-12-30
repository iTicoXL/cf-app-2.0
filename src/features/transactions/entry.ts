export const methods = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Débito',
  credito: 'Crédito',
  transferencia: 'Transferência',
};

export type Kind = 'receita' | 'despesa';
export type Payment = keyof typeof methods;

type Draft = {
  kind: Kind;
  description: string;
  cents: number | null;
  date: string | undefined;
  category: string;
  account: string;
  payment: Payment | '';
  notes: string;
  responsible: string;
};

export function prepareEntry(draft: Draft) {
  const description = draft.description.trim();
  if (!description || description.length > 200)
    return { error: 'Informe uma descrição com até 200 caracteres.' };
  if (!draft.cents || draft.cents < 0 || !Number.isSafeInteger(draft.cents))
    return {
      error: 'Informe um valor positivo, como 125,90. O tipo define o sinal.',
    };
  if (!draft.date) return { error: 'Confira a data. Use DD/MM/AAAA.' };
  if (!draft.account) return { error: 'Selecione uma conta bancária.' };
  if (draft.kind === 'despesa' && !draft.category)
    return { error: 'Selecione uma categoria para a despesa.' };
  if (!draft.payment) return { error: 'Selecione uma forma de pagamento.' };
  return {
    record: {
      description,
      amount_cents: draft.kind === 'receita' ? draft.cents : -draft.cents,
      occurred_on: draft.date,
      account_id: draft.account,
      category_id: draft.category || null,
      payment_method: draft.payment,
      notes: draft.notes.trim() || null,
      responsible: draft.responsible.trim() || null,
    },
  };
}
