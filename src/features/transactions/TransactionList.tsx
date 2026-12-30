import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../../services/supabase';
import { displayDate } from '../bills/dates';
import { formatCents } from '../../utils/money';
import { methods, type Payment } from './entry';
import { transactions, formatCurrency } from './demo';

export function TransactionList({ limit }: { limit?: number }) {
  return supabase ? <History limit={limit} /> : <Examples limit={limit} />;
}

export type Movement = {
  id: string;
  description: string;
  occurred_on: string;
  amount_cents: number;
  payment_method: Payment;
  notes: string | null;
  responsible: string | null;
  card_name?: string | null;
  installments?: number | null;
  reimbursement_cents?: number;
  accounts: { name: string } | null;
  categories: { name: string } | null;
};

export const detailColumns =
  'id,description,occurred_on,amount_cents,payment_method,notes,responsible,accounts(name),categories(name)';

export const historyColumns =
  'id,description,occurred_on,amount_cents,payment_method,notes,responsible,accounts,categories,card_name,installments,reimbursement_cents';

function History({ limit = 3 }: { limit?: number }) {
  const [items, setItems] = useState<Movement[]>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>(
    'loading',
  );
  const load = useCallback(() => {
    if (!supabase) return;
    const controller = new AbortController();
    setStatus('loading');
    supabase
      .from('movement_history')
      .select(historyColumns)
      .order('occurred_on', { ascending: false })
      .order('id')
      .limit(limit)
      .abortSignal(controller.signal)
      .returns<Movement[]>()
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setItems(data ?? []);
        setStatus(error ? 'failed' : 'ready');
      });
    return () => controller.abort();
  }, [limit]);
  useFocusEffect(load);
  if (status === 'loading')
    return <Text style={styles.info}>Carregando movimentações…</Text>;
  if (status === 'failed')
    return (
      <Pressable accessibilityRole="button" onPress={load}>
        <Text style={styles.link}>Falha ao carregar. Tentar novamente</Text>
      </Pressable>
    );
  if (!items.length)
    return <Text style={styles.info}>Nenhuma movimentação registrada.</Text>;
  return <MovementCards items={items} />;
}

export function MovementCards({ items }: { items: Movement[] }) {
  const [expanded, setExpanded] = useState<string>();
  return (
    <>
      {items.map((item) => {
        const debt = item.id.startsWith('debt-');
        const goal = item.id.startsWith('goal-');
        const income = item.amount_cents > 0;
        const open = expanded === item.id;
        return (
          <View key={item.id} style={styles.transactionCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Toque para ver detalhes e ações"
              accessibilityState={{ expanded: open }}
              onPress={() => setExpanded(open ? undefined : item.id)}
            >
              <View style={{ gap: 5 }}>
                <View style={styles.line}>
                  <Text style={[styles.transactionName, { flexShrink: 1 }]}>
                    {item.description}
                  </Text>
                  <Text
                    style={
                      income
                        ? styles.transactionIncome
                        : styles.transactionExpense
                    }
                  >
                    {income ? '+ ' : '− '}
                    {formatCents(Math.abs(item.amount_cents))}
                  </Text>
                </View>
                <Text style={styles.info}>
                  {displayDate(item.occurred_on)} ·{' '}
                  {debt
                    ? 'Dívidas e recebimentos'
                    : goal
                      ? 'Objetivo'
                      : (item.categories?.name ?? 'Sem categoria')}{' '}
                  ·{' '}
                  {item.card_name
                    ? 'Crédito · ' +
                      item.card_name +
                      ' · ' +
                      (item.installments === 1
                        ? 'À vista'
                        : item.installments + 'x')
                    : item.accounts?.name}
                </Text>
                {!!item.reimbursement_cents && (
                  <Text style={styles.info}>
                    Sua parte ·{' '}
                    {formatCents(-item.amount_cents - item.reimbursement_cents)}{' '}
                    · {item.responsible} ·{' '}
                    {formatCents(item.reimbursement_cents)}
                  </Text>
                )}
                {open && (
                  <>
                    <Text style={styles.info}>
                      {debt
                        ? income
                          ? 'Entrada'
                          : 'Saída'
                        : goal
                          ? income
                            ? 'Resgate'
                            : 'Aporte'
                          : income
                            ? 'Receita'
                            : 'Despesa'}{' '}
                      · {methods[item.payment_method]}
                    </Text>
                    {!!item.responsible && (
                      <Text style={styles.info}>
                        Responsável: {item.responsible}
                      </Text>
                    )}
                    {!!item.notes && (
                      <Text style={styles.info}>{item.notes}</Text>
                    )}
                  </>
                )}
              </View>
            </Pressable>
            {open && !!item.reimbursement_cents && (
              <Link
                style={styles.link}
                href={{
                  pathname: '/reembolsos',
                  params: { id: item.id.slice(5) },
                }}
              >
                Ver reembolso
              </Link>
            )}
            {open && goal && (
              <Link style={styles.link} href="/objetivos">
                Ver objetivos
              </Link>
            )}
            {open && debt && (
              <Link href="/dividas" style={styles.link}>
                Ver dívidas e recebimentos
              </Link>
            )}
            {open && supabase && !goal && !debt && (
              <View style={styles.actions}>
                <Link
                  href={{
                    pathname: '/movimentacao',
                    params: { id: item.id, acao: 'editar' },
                  }}
                  style={styles.link}
                >
                  Editar
                </Link>
                <Link
                  href={{
                    pathname: '/movimentacao',
                    params: { id: item.id, acao: 'excluir' },
                  }}
                  style={[styles.link, { color: '#FFADA9' }]}
                >
                  Excluir
                </Link>
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}

function Examples({ limit }: { limit?: number }) {
  return (
    <>
      {transactions.slice(0, limit).map((transaction) => (
        <View
          key={transaction.name}
          style={[styles.transactionCard, styles.exampleCard]}
        >
          <View style={styles.transactionIcon}>
            <Text>{transaction.icon}</Text>
          </View>

          <View style={styles.transactionInfo}>
            <Text style={styles.transactionName}>{transaction.name}</Text>
            <Text style={styles.transactionDate}>{transaction.date}</Text>
          </View>

          <Text
            style={
              transaction.amount > 0
                ? styles.transactionIncome
                : styles.transactionExpense
            }
          >
            {transaction.amount > 0 ? '+' : '−'}{' '}
            {formatCurrency(Math.abs(transaction.amount))}
          </Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  info: { color: '#B4C4DC', fontSize: 14, lineHeight: 20 },
  link: { color: '#80AEFF', fontWeight: 'bold', paddingVertical: 16 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#435A76',
    marginTop: 12,
    marginBottom: -10,
  },
  transactionCard: {
    backgroundColor: '#1B2C45',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#2C405C',
  },
  exampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  transactionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#293D59',
    justifyContent: 'center',
    alignItems: 'center',
  },
  transactionInfo: {
    flex: 1,
    marginLeft: 12,
  },
  transactionName: {
    color: '#F0F4FA',
    fontSize: 14,
    fontWeight: '600',
  },
  transactionDate: {
    color: '#8495AC',
    fontSize: 12,
    marginTop: 4,
  },
  transactionIncome: {
    color: '#62D6A5',
    fontSize: 13,
    fontWeight: 'bold',
  },
  transactionExpense: {
    color: '#FF9292',
    fontSize: 13,
    fontWeight: 'bold',
  },
});
