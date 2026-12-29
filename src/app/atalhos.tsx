import { Link, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { Screen, theme } from '../components/Screen';

export default function Atalhos() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  const title =
    tipo === 'receita'
      ? 'Nova receita'
      : tipo === 'despesa'
        ? 'Nova despesa'
        : 'Minhas contas';
  return (
    <Screen title={title}>
      <Text style={{ color: theme.muted, lineHeight: 24 }}>
        O cadastro ainda está em desenvolvimento. Por enquanto, você pode
        consultar as movimentações de exemplo.
      </Text>
      <Link
        replace
        href="/movimentos"
        style={{ color: theme.accent, paddingVertical: 18 }}
      >
        Ver movimentos
      </Link>
    </Screen>
  );
}
