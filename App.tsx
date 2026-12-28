
import React, { useState } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
} from 'react-native';

const tabs = [
  { label: 'Início', icon: '⌂' },
  { label: 'Movimentos', icon: '⇄' },
  { label: 'Cartões', icon: '▣' },
  { label: 'Planejamento', icon: '◎' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('Início');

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
          <Text style={styles.balanceLabel}>Saldo total disponível</Text>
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
          <Text style={styles.sectionTitle}>Resumo financeiro</Text>
          <Text style={styles.period}>Este mês</Text>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryIcon}>💰</Text>
            <Text style={styles.summaryLabel}>Receitas</Text>
            <Text style={styles.summaryValue}>R$ 5.800</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryIcon}>💸</Text>
            <Text style={styles.summaryLabel}>Despesas</Text>
            <Text style={styles.summaryValue}>R$ 1.550</Text>
          </View>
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
          <Text style={styles.sectionTitle}>Últimas movimentações</Text>
          <Text style={styles.seeAll}>Ver todas</Text>
        </View>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text>💼</Text>
          </View>
          <View style={styles.transactionInfo}>
            <Text style={styles.transactionName}>Salário</Text>
            <Text style={styles.transactionDate}>Hoje</Text>
          </View>
          <Text style={styles.transactionIncome}>+ R$ 5.000,00</Text>
        </View>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text>🛒</Text>
          </View>
          <View style={styles.transactionInfo}>
            <Text style={styles.transactionName}>Supermercado</Text>
            <Text style={styles.transactionDate}>Ontem</Text>
          </View>
          <Text style={styles.transactionExpense}>- R$ 350,00</Text>
        </View>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text>🚗</Text>
          </View>
          <View style={styles.transactionInfo}>
            <Text style={styles.transactionName}>Combustível</Text>
            <Text style={styles.transactionDate}>15 dez.</Text>
          </View>
          <Text style={styles.transactionExpense}>- R$ 150,00</Text>
        </View>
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
    backgroundColor: '#F4F6FA',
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
    color: '#718096',
    fontSize: 14,
  },
  headerTitle: {
    color: '#17243A',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 4,
  },
  avatar: {
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: '#DCE8FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#2864D8',
    fontWeight: 'bold',
  },
  balanceCard: {
    backgroundColor: '#172943',
    borderRadius: 20,
    padding: 22,
    marginBottom: 28,
  },
  balanceLabel: {
    color: '#C1CDDD',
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
    color: '#C1CDDD',
    fontSize: 13,
    marginBottom: 7,
  },
  income: {
    color: '#62D6A5',
    fontSize: 17,
    fontWeight: 'bold',
  },
  expense: {
    color: '#FF9B9B',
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
    color: '#17243A',
    fontSize: 17,
    fontWeight: 'bold',
  },
  period: {
    color: '#718096',
    fontSize: 13,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 27,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
  },
  summaryIcon: {
    fontSize: 22,
    marginBottom: 10,
  },
  summaryLabel: {
    color: '#718096',
    fontSize: 13,
  },
  summaryValue: {
    color: '#17243A',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 6,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  action: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  actionIcon: {
    color: '#2864D8',
    fontSize: 25,
    fontWeight: 'bold',
    marginBottom: 7,
  },
  actionText: {
    color: '#34445B',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  seeAll: {
    color: '#2864D8',
    fontSize: 13,
    fontWeight: '600',
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  transactionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#F0F3F8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  transactionInfo: {
    flex: 1,
    marginLeft: 12,
  },
  transactionName: {
    color: '#17243A',
    fontSize: 14,
    fontWeight: '600',
  },
  transactionDate: {
    color: '#8995A6',
    fontSize: 12,
    marginTop: 4,
  },
  transactionIncome: {
    color: '#159B68',
    fontSize: 13,
    fontWeight: 'bold',
  },
  transactionExpense: {
    color: '#D85D5D',
    fontSize: 13,
    fontWeight: 'bold',
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E8ECF2',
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
    color: '#8995A6',
  },
  tabLabel: {
    fontSize: 10,
    color: '#8995A6',
  },
  activeTab: {
    color: '#2864D8',
    fontWeight: 'bold',
  },
});