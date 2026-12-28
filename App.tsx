
import React, { useState } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const categories = [
  { name: 'Conta fixa', value: 800, color: '#5685F5' },
  { name: 'Lazer', value: 450, color: '#A47AF5' },
  { name: 'Conta variável', value: 300, color: '#31BFA5' },
  { name: 'Investimento', value: 500, color: '#E8B65B' },
  { name: 'Empréstimo', value: 150, color: '#E47777' },
];

const transactions = [
  {
    name: 'Salário',
    date: 'Hoje',
    value: '+ R$ 5.000,00',
    icon: '💼',
    income: true,
  },
  {
    name: 'Supermercado',
    date: 'Ontem',
    value: '- R$ 350,00',
    icon: '🛒',
    income: false,
  },
  {
    name: 'Combustível',
    date: '15 dez.',
    value: '- R$ 150,00',
    icon: '🚗',
    income: false,
  },
];

const totalExpenses = categories.reduce(
  (total, category) => total + category.value,
  0,
);

const formatCurrency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

  
function ExpenseChart() {
  const size = 190;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let accumulated = 0;

  return (
    <View style={styles.chartContainer}>
      <View style={styles.chart}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#28364A"
            strokeWidth={strokeWidth}
            fill="none"
          />

          {categories.map((category) => {
            const segmentLength =
              (category.value / totalExpenses) * circumference;

            const offset = accumulated;
            accumulated += segmentLength;

            return (
              <Circle
                key={category.name}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={category.color}
                strokeWidth={strokeWidth}
                fill="none"
                strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
                strokeDashoffset={-offset}
                rotation={-90}
                origin={`${size / 2}, ${size / 2}`}
              />
            );
          })}
        </Svg>

        {(() => {
          let currentAngle = 0;

          return categories.map((category) => {
            const percentage = (category.value / totalExpenses) * 100;
            const segmentAngle = (category.value / totalExpenses) * 360;
            const middleAngle = currentAngle + segmentAngle / 2;
            currentAngle += segmentAngle;

            const angle = (middleAngle - 90) * (Math.PI / 180);
            const labelRadius = radius;

            const left =
              size / 2 + labelRadius * Math.cos(angle) - 18;
            const top =
              size / 2 + labelRadius * Math.sin(angle) - 8;

            return (
              <Text
                key={category.name}
                style={[
                  styles.chartPercentage,
                  {
                    left,
                    top,
                  },
                ]}
              >
                {percentage.toFixed(0)}%
              </Text>
            );
          });
        })()}

        <View style={styles.chartCenter}>
          <Text style={styles.chartCenterLabel}>
            Total de despesas
          </Text>
          <Text style={styles.chartCenterValue}>
            {formatCurrency(totalExpenses)}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {categories.map((category) => {
          const percentage = (category.value / totalExpenses) * 100;

          return (
            <View key={category.name} style={styles.legendItem}>
              <View style={styles.legendLeft}>
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: category.color },
                  ]}
                />
                <Text style={styles.legendName}>
                  {category.name}
                </Text>
              </View>

              <View style={styles.legendRight}>
                <Text style={styles.legendValue}>
                  {formatCurrency(category.value)}
                </Text>
                <Text style={styles.legendPercentage}>
                  {percentage.toFixed(1).replace('.', ',')}%
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}



export default function App() {
  const [activeTab, setActiveTab] = useState('Início');

  const tabs = [
    { label: 'Início', icon: '⌂' },
    { label: 'Movimentos', icon: '⇄' },
    { label: 'Cartões', icon: '▣' },
    { label: 'Planejamento', icon: '◎' },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#101B2D" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Olá! 👋</Text>
            <Text style={styles.headerTitle}>Meu financeiro</Text>
          </View>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>CF</Text>
          </View>
        </View>

        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>
            Saldo total disponível
          </Text>

          <Text style={styles.balanceValue}>R$ 4.250,00</Text>

          <View style={styles.balanceDivider} />

          <View style={styles.balanceDetails}>
            <View>
              <Text style={styles.detailLabel}>↑ Receitas</Text>
              <Text style={styles.income}>R$ 5.800,00</Text>
            </View>

            <View>
              <Text style={styles.detailLabel}>↓ Despesas</Text>
              <Text style={styles.expense}>R$ 1.550,00</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>
              Despesas por categoria
            </Text>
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
        </View>

        <View style={styles.quickActions}>
          <Pressable style={styles.action}>
            <Text style={styles.actionIcon}>＋</Text>
            <Text style={styles.actionText}>Nova receita</Text>
          </Pressable>

          <Pressable style={styles.action}>
            <Text style={styles.actionIcon}>－</Text>
            <Text style={styles.actionText}>Nova despesa</Text>
          </Pressable>

          <Pressable style={styles.action}>
            <Text style={styles.actionIcon}>▤</Text>
            <Text style={styles.actionText}>Minhas contas</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Últimas movimentações
          </Text>

          <Text style={styles.seeAll}>Ver todas</Text>
        </View>

        {transactions.map((transaction) => (
          <View
            key={transaction.name}
            style={styles.transactionCard}
          >
            <View style={styles.transactionIcon}>
              <Text>{transaction.icon}</Text>
            </View>

            <View style={styles.transactionInfo}>
              <Text style={styles.transactionName}>
                {transaction.name}
              </Text>
              <Text style={styles.transactionDate}>
                {transaction.date}
              </Text>
            </View>

            <Text
              style={
                transaction.income
                  ? styles.transactionIncome
                  : styles.transactionExpense
              }
            >
              {transaction.value}
            </Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottomBar}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.label}
            style={styles.tab}
            onPress={() => setActiveTab(tab.label)}
          >
            <Text
              style={[
                styles.tabIcon,
                activeTab === tab.label && styles.activeTab,
              ]}
            >
              {tab.icon}
            </Text>

            <Text
              style={[
                styles.tabLabel,
                activeTab === tab.label && styles.activeTab,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101B2D',
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 52,
    paddingBottom: 30,
  },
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
    backgroundColor: '#1B2C45',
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
    backgroundColor: '#1B2C45',
    borderRadius: 18,
    padding: 18,
    marginBottom: 27,
    borderWidth: 1,
    borderColor: '#2C405C',
  },
  chartContainer: {
    alignItems: 'center',
  },
  chart: {
    width: 190,
    height: 190,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  chartCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartCenterLabel: {
    color: '#93A4BB',
    fontSize: 11,
  },
  chartCenterValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 5,
  },
  legend: {
    width: '100%',
    gap: 15,
  },
  legendItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendName: {
    color: '#D5DFED',
    fontSize: 13,
  },
  legendRight: {
    alignItems: 'flex-end',
  },
  legendValue: {
    color: '#F0F4FA',
    fontSize: 13,
    fontWeight: '600',
  },
  legendPercentage: {
    color: '#8495AC',
    fontSize: 11,
    marginTop: 3,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  action: {
    flex: 1,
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
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  seeAll: {
    color: '#8DAEFF',
    fontSize: 13,
    fontWeight: '600',
  },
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
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#17263B',
    borderTopWidth: 1,
    borderTopColor: '#2C405C',
    paddingTop: 12,
    paddingBottom: 20,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabIcon: {
    fontSize: 22,
    color: '#8495AC',
  },
  tabLabel: {
    fontSize: 10,
    color: '#8495AC',
  },
  activeTab: {
    color: '#75A1FF',
    fontWeight: 'bold',
  },
  chartPercentage: {
  position: 'absolute',
  color: '#FFFFFF',
  fontSize: 9,
  fontWeight: 'bold',
  width: 36,
  textAlign: 'center',
},
});
