import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

function UserCategories() {
  const [summary, setSummary] = useState('Carregando categorias…');
  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    supabase
      .from('categories')
      .select('name')
      .order('name')
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setSummary(
          error
            ? 'Não foi possível carregar suas categorias.'
            : data.map((item) => item.name).join(' · ') || 'Sem categorias.',
        );
      });
    return () => controller.abort();
  }, []);

  return (
    <Text style={{ color: theme.muted, lineHeight: 24, marginTop: 16 }}>
      Suas categorias{'\n'}
      {summary}
    </Text>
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
      {supabase && tipo === 'despesa' && <UserCategories />}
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
