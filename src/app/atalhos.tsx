import { Redirect, useLocalSearchParams } from 'expo-router';
import { Preview } from '../components/Screen';
import { EntryForm } from '../features/transactions/EntryForm';
import { supabase } from '../services/supabase';

export default function Atalhos() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  if (tipo === 'contas') return <Redirect href="/contas" />;
  if (tipo !== 'receita' && tipo !== 'despesa')
    return <Redirect href="/movimentos" />;
  if (!supabase)
    return (
      <Preview title="Movimentos">
        Entre com uma conta do Supabase para registrar receitas e despesas.
      </Preview>
    );
  return <EntryForm key={tipo} kind={tipo} />;
}
