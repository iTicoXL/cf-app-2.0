import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Screen } from '../components/Screen';
import { displayDate } from '../features/bills/dates';
import {
  EntryForm,
  type EditableMovement,
} from '../features/transactions/EntryForm';
import { detailColumns } from '../features/transactions/TransactionList';
import { methods } from '../features/transactions/entry';
import { supabase } from '../services/supabase';
import { formatCents } from '../utils/money';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/movimentos');
}

export default function MovementScreen() {
  const { id, acao } = useLocalSearchParams();
  if (
    typeof id !== 'string' ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
    (acao !== 'editar' && acao !== 'excluir') ||
    !supabase
  )
    return (
      <Screen title="Movimentação indisponível">
        <Cancel />
      </Screen>
    );
  return <Action key={id + acao} id={id} editing={acao === 'editar'} />;
}

function Cancel({ disabled = false }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={close}>
      <Text style={s.link}>Cancelar</Text>
    </Pressable>
  );
}

function Action({ id, editing }: { id: string; editing: boolean }) {
  const [item, setItem] = useState<EditableMovement | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    supabase
      ?.from('transactions')
      .select(detailColumns + ',account_id,category_id')
      .eq('id', id)
      .abortSignal(controller.signal)
      .returns<EditableMovement[]>()
      .maybeSingle()
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (!data)
          setError(
            error
              ? 'Falha ao carregar a movimentação.'
              : 'Movimentação indisponível.',
          );
        else setItem(data);
      });
    return () => controller.abort();
  }, [id, attempt]);

  async function remove() {
    if (!supabase || busy || editing || !item) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('id', item.id)
        .select('id')
        .single();
      if (error?.code === 'PGRST116')
        return setError(
          'Movimentação indisponível. Volte à lista para conferir.',
        );
      if (error) throw error;
      close();
    } catch {
      setError(
        'Não foi possível confirmar a exclusão. Confira a lista antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (!item)
    return (
      <Screen title="Movimentação">
        <Text style={s.text}>{error || 'Carregando…'}</Text>
        {!!error && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setError('');
              retry((n) => n + 1);
            }}
          >
            <Text style={s.link}>Tentar novamente</Text>
          </Pressable>
        )}
        <Cancel />
      </Screen>
    );
  if (editing)
    return (
      <EntryForm
        kind={item.amount_cents > 0 ? 'receita' : 'despesa'}
        edit={{ item, close }}
      />
    );
  return (
    <Screen title="Excluir movimentação?">
      <Text style={s.text}>{item.description}</Text>
      <Text style={s.text}>
        {formatCents(item.amount_cents)} · {displayDate(item.occurred_on)}
      </Text>
      <Text style={s.text}>
        {item.accounts?.name} · {methods[item.payment_method]} ·{' '}
        {item.categories?.name ?? 'Sem categoria'}
      </Text>
      <Text style={s.text}>
        A exclusão é permanente e altera o resumo financeiro.
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        style={s.remove}
        disabled={busy}
        onPress={remove}
      >
        <Text style={s.label}>
          {busy ? 'Excluindo…' : 'Confirmar exclusão'}
        </Text>
      </Pressable>
      <Cancel disabled={busy} />
    </Screen>
  );
}

const s = StyleSheet.create({
  text: { color: 'white', fontSize: 16, lineHeight: 24, marginBottom: 12 },
  link: {
    color: '#80AEFF',
    fontWeight: 'bold',
    paddingVertical: 16,
    textAlign: 'center',
  },
  remove: { backgroundColor: '#A32D3D', borderRadius: 12, padding: 16 },
  label: { color: 'white', fontWeight: 'bold', textAlign: 'center' },
});
