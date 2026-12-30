import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { useCategories } from '../features/categories/useCategories';
import { supabase } from '../services/supabase';

function UserCategories() {
  const { categories, loading, failed } = useCategories();
  const summary = loading
    ? 'Carregando categorias…'
    : failed
      ? 'Não foi possível carregar suas categorias.'
      : categories.map((item) => item.name).join(' · ') || 'Sem categorias.';

  return (
    <>
      <Text style={{ color: theme.muted, lineHeight: 24, marginTop: 16 }}>
        Suas categorias{'\n'}
        {summary}
      </Text>
      <Link
        href="/categorias"
        style={{ color: theme.accent, paddingVertical: 14 }}
      >
        Gerenciar categorias
      </Link>
    </>
  );
}

export default function Atalhos() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  if (tipo === 'contas') return <Redirect href="/contas" />;
  const title = tipo === 'receita' ? 'Nova receita' : 'Nova despesa';
  return (
    <Screen title={title}>
      <Text style={{ color: theme.muted, lineHeight: 24 }}>
        O cadastro ainda está em desenvolvimento. Por enquanto, você pode
        consultar as movimentações de exemplo.
      </Text>
      {supabase && <UserCategories />}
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
