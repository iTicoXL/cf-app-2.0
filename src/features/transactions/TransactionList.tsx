import { StyleSheet, Text, View } from 'react-native';
import { transactions, formatCurrency } from './demo';

export function TransactionList({ limit }: { limit?: number }) {
  return (
    <>
      {transactions.slice(0, limit).map((transaction) => (
        <View key={transaction.name} style={styles.transactionCard}>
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
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1B2C45',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#2C405C',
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
