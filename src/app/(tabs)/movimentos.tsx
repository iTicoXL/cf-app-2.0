import { Screen } from '../../components/Screen';
import { Link } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { useAuth } from '../../features/auth/Auth';
import { MovementExplorer } from '../../features/transactions/MovementExplorer';

export default function Movimentos() {
  const { preview } = useAuth();
  return (
    <Screen title={preview ? 'Movimentos · Exemplo' : 'Movimentos'}>
      {!preview && (
        <View style={styles.actions}>
          <Link
            style={[styles.link, { color: '#72DEBC' }]}
            href="/atalhos?tipo=receita"
          >
            + Receita
          </Link>
          <Link
            style={[styles.link, { color: '#FFADA9' }]}
            href="/atalhos?tipo=despesa"
          >
            − Despesa
          </Link>
        </View>
      )}
      <MovementExplorer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  link: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 14,
    fontWeight: 'bold',
    backgroundColor: '#1B2C45',
    borderRadius: 12,
  },
});
