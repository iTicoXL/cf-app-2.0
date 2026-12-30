import { Link, router, useFocusEffect } from 'expo-router';
import { useState, useCallback } from 'react';
import { supabase } from '../../services/supabase';
import { formatCents } from '../../utils/money';
import { useAuth } from '../../features/auth/Auth';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, theme } from '../../components/Screen';
import { ExpenseChart } from '../../features/dashboard/ExpenseChart';
import { TransactionList } from '../../features/transactions/TransactionList';
import {
  totalIncome,
  totalExpenses,
  formatCurrency,
} from '../../features/transactions/demo';

export default function Dashboard() {
  const { signOut, preview } = useAuth();
  const [failed, setFailed] = useState(false);
  const [balance, setBalance] = useState<number | null>();
  useFocusEffect(
    useCallback(() => {
      if (preview || !supabase) return;
      const ctrl = new AbortController();
      supabase
        .from('account_balances')
        .select('balance_cents')
        .abortSignal(ctrl.signal)
        .then(({ data, error }) => {
          if (!ctrl.signal.aborted)
            setBalance(
              error ? null : data.reduce((sum, a) => sum + a.balance_cents, 0),
            );
        });
      return () => ctrl.abort();
    }, [preview]),
  );
  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>
            {preview ? 'Olá! 👋 · Demonstração' : 'Olá! 👋'}
          </Text>
          <Text style={styles.headerTitle}>Meu financeiro</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          style={styles.avatar}
          onPress={() => signOut().catch(() => setFailed(true))}
        >
          <Text style={styles.avatarText}>Sair</Text>
        </Pressable>
      </View>
      {failed && (
        <Text accessibilityRole="alert" style={styles.greeting}>
          Não foi possível sair. Tente novamente.
        </Text>
      )}
      {!preview && (
        <Text style={styles.greeting}>
          O gráfico de categorias é um exemplo.
        </Text>
      )}

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Saldo total disponível</Text>

        <Text style={styles.balanceValue}>
          {preview
            ? formatCurrency(totalIncome - totalExpenses)
            : balance === undefined
              ? 'Carregando…'
              : balance === null
                ? 'Indisponível'
                : formatCents(balance)}
        </Text>

        <View style={styles.balanceDivider} />

        {!preview ? (
          <Link href="/contas-bancarias" style={styles.seeAll}>
            Ver saldos por conta
          </Link>
        ) : (
          <View style={styles.balanceDetails}>
            <View>
              <Text style={styles.detailLabel}>↑ Receitas</Text>
              <Text style={styles.income}>{formatCurrency(totalIncome)}</Text>
            </View>

            <View>
              <Text style={styles.detailLabel}>↓ Despesas</Text>
              <Text style={styles.expense}>
                {formatCurrency(totalExpenses)}
              </Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Despesas por categoria</Text>
          <Text style={styles.sectionSubtitle}>
            Distribuição dos seus gastos
          </Text>
        </View>

        <Text style={styles.period}>Este mês</Text>
      </View>

      <View style={styles.expenseCard}>
        <ExpenseChart />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Acesso rápido</Text>
        {!preview && (
          <Link href="/categorias" style={styles.seeAll}>
            Categorias
          </Link>
        )}
      </View>

      <View style={styles.quickActions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/atalhos?tipo=receita')}
          style={styles.action}
        >
          <Text style={styles.actionIcon}>＋</Text>
          <Text style={styles.actionText}>Nova receita</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/atalhos?tipo=despesa')}
          style={styles.action}
        >
          <Text style={styles.actionIcon}>－</Text>
          <Text style={styles.actionText}>Nova despesa</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/contas')}
          style={styles.action}
        >
          <Text style={styles.actionIcon}>▤</Text>
          <Text style={styles.actionText}>Minhas contas</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/contas-bancarias')}
          style={styles.action}
        >
          <Text style={styles.actionIcon}>🏦</Text>
          <Text style={styles.actionText}>Contas bancárias</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Últimas movimentações</Text>

        <Link href="/movimentos" style={styles.seeAll}>
          Ver todas
        </Link>
      </View>
      <TransactionList limit={3} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
  },
  greeting: {
    color: '#93A4BB',
    fontSize: 14,
  },
  headerTitle: {
    color: '#F5F7FB',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 4,
  },
  avatar: {
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: '#263B5B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#75A1FF',
    fontWeight: 'bold',
  },
  balanceCard: {
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 22,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#2C405C',
  },
  balanceLabel: {
    color: '#A9B8CC',
    fontSize: 14,
  },
  balanceValue: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 10,
  },
  balanceDivider: {
    height: 1,
    backgroundColor: '#40516A',
    marginVertical: 20,
  },
  balanceDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    color: '#A9B8CC',
    fontSize: 13,
    marginBottom: 7,
  },
  income: {
    color: '#62D6A5',
    fontSize: 17,
    fontWeight: 'bold',
  },
  expense: {
    color: '#FF9292',
    fontSize: 17,
    fontWeight: 'bold',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    marginTop: 5,
  },
  sectionTitle: {
    color: '#F0F4FA',
    fontSize: 17,
    fontWeight: 'bold',
  },
  sectionSubtitle: {
    color: '#8495AC',
    fontSize: 12,
    marginTop: 5,
  },
  period: {
    color: '#8DAEFF',
    fontSize: 13,
  },
  expenseCard: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 18,
    marginBottom: 27,
    borderWidth: 1,
    borderColor: '#2C405C',
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 28,
  },
  action: {
    flexGrow: 1,
    flexBasis: '46%',
    backgroundColor: '#1B2C45',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2C405C',
  },
  actionIcon: {
    color: '#75A1FF',
    fontSize: 25,
    fontWeight: 'bold',
    marginBottom: 7,
  },
  actionText: {
    color: '#D5DFED',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  seeAll: {
    color: '#8DAEFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
