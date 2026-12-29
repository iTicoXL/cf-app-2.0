// Movimentações fictícias do mês, em centavos. Saídas têm sinal negativo.
export const transactions = [
  {
    name: 'Salário',
    date: 'Hoje',
    amount: 500000,
    icon: '💼',
    category: 'Receita',
  },
  {
    name: 'Supermercado',
    date: 'Ontem',
    amount: -35000,
    icon: '🛒',
    category: 'Conta variável',
  },
  {
    name: 'Combustível',
    date: '15 dez.',
    amount: -15000,
    icon: '🚗',
    category: 'Conta variável',
  },
  {
    name: 'Aluguel',
    date: '12 dez.',
    amount: -60000,
    icon: '🏠',
    category: 'Conta fixa',
  },
  {
    name: 'Viagem',
    date: '10 dez.',
    amount: -45000,
    icon: '🎒',
    category: 'Lazer',
  },
  {
    name: 'Aporte',
    date: '08 dez.',
    amount: -50000,
    icon: '📈',
    category: 'Investimento',
  },
  {
    name: 'Parcela',
    date: '05 dez.',
    amount: -15000,
    icon: '📄',
    category: 'Empréstimo',
  },
  {
    name: 'Freelance',
    date: '02 dez.',
    amount: 80000,
    icon: '💻',
    category: 'Receita',
  },
];

const colors: Record<string, string> = {
  'Conta fixa': '#5685F5',
  Lazer: '#A47AF5',
  'Conta variável': '#31BFA5',
  Investimento: '#E8B65B',
  Empréstimo: '#E47777',
};

const expenses = new Map<string, number>();
for (const { amount, category } of transactions) {
  if (amount < 0)
    expenses.set(category, (expenses.get(category) ?? 0) - amount);
}

export const categories = Array.from(expenses, ([name, value]) => ({
  name,
  value,
  color: colors[name] ?? '#94A3B8',
}));
export const totalIncome = transactions.reduce(
  (sum, item) => sum + Math.max(item.amount, 0),
  0,
);
export const totalExpenses = categories.reduce(
  (total, category) => total + category.value,
  0,
);
export const formatCurrency = (value: number) =>
  (value / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
