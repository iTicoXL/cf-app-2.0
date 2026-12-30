export const categoryLabels = {
  receita: 'Receita',
  despesa: 'Despesa',
  ambas: 'Ambas',
};
export type CategoryKind = keyof typeof categoryLabels;
export type Category = { id: string; name: string; kind?: CategoryKind };

export function optionsFor(
  categories: Category[],
  kind: 'receita' | 'despesa',
) {
  const matches = categories.filter(
    (item) => item.kind === kind || item.kind === 'ambas',
  );
  return kind === 'receita'
    ? [{ id: '', name: 'Sem categoria' }, ...matches]
    : matches;
}

export const duplicateMessage = 'Você já tem uma categoria com esse nome.';

export function cleanName(value: string) {
  return value.trim().replace(/\s+/g, ' ').normalize('NFC');
}

export function validateName(
  value: string,
  categories: Category[],
  editingId?: string,
) {
  const name = cleanName(value);
  if (!name) return 'Informe o nome da categoria.';
  if (name.length > 100) return 'Use até 100 caracteres.';
  if (
    categories.some(
      (item) =>
        item.id !== editingId &&
        cleanName(item.name).toLocaleLowerCase('pt-BR') ===
          name.toLocaleLowerCase('pt-BR'),
    )
  )
    return duplicateMessage;
  return '';
}
