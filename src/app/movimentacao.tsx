import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import {
  Form as PurchaseForm,
  type StoredPurchase,
} from '../features/cards/Purchases';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/movimentos');
}

export default function MovementScreen() {
  const { id, acao } = useLocalSearchParams();
  if (
    typeof id !== 'string' ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(
      id.replace(/^card-/, ''),
    ) ||
    (acao !== 'editar' && acao !== 'excluir') ||
    !supabase
  )
    return (
      <Screen title="Movimentação indisponível">
        <Cancel />
      </Screen>
    );
  if (id.startsWith('card-'))
    return (
      <PurchaseAction
        key={id + acao}
        id={id.slice(5)}
        editing={acao === 'editar'}
      />
    );
  return <Action key={id + acao} id={id} editing={acao === 'editar'} />;
}

function PurchaseAction({ id, editing }: { id: string; editing: boolean }) {
  const [purchase, setPurchase] = useState<StoredPurchase | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    supabase
      ?.from('card_purchases')
      .select(
        'id,description,total_cents,installments,purchased_on,responsible,reimbursement_cents,notes,revision,closing_day,due_day,category_id,categories(name),credit_cards(id,name,bank_name,limit_cents,archived,closing_day,due_day)',
      )
      .eq('id', id)
      .abortSignal(ctrl.signal)
      .returns<StoredPurchase[]>()
      .maybeSingle()
      .then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        if (!data?.credit_cards)
          setError(
            error
              ? 'Falha ao carregar a compra. Volte e tente novamente.'
              : 'Compra indisponível.',
          );
        else setPurchase(data);
      });
    return () => ctrl.abort();
  }, [id]);
  async function remove() {
    if (!supabase || !purchase || busy || editing) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('card_purchases')
        .delete()
        .eq('id', id)
        .eq('revision', purchase.revision)
        .select('id')
        .single();
      if (error?.code === '23001' || error?.code === '23503')
        return setError(
          'Há recebimentos vinculados à compra. Confira o histórico de reembolsos antes de excluir.',
        );
      if (error?.message === 'invoice_has_payment')
        return setError(
          'Esta compra tem parcela em uma fatura com pagamento e não pode ser excluída.',
        );
      if (error?.code === 'PGRST116')
        return setError(
          'A compra mudou ou foi excluída. Volte ao histórico e confira.',
        );
      if (error) throw error;
      close();
    } catch {
      setError('Não foi possível confirmar a exclusão. Confira o histórico.');
    } finally {
      setBusy(false);
    }
  }
  if (!purchase)
    return (
      <Screen title="Compra">
        <Text style={s.text}>{error || 'Carregando…'}</Text>
        <Cancel />
      </Screen>
    );
  const card = {
    ...purchase.credit_cards,
    closing_day: purchase.closing_day,
    due_day: purchase.due_day,
  };
  if (editing)
    return (
      <Screen>
        <View style={{ gap: 14 }}>
          <PurchaseForm
            card={card}
            purchase={purchase}
            close={close}
            saved={close}
          />
        </View>
      </Screen>
    );
  return (
    <Screen title="Excluir compra?">
      <Text style={s.text}>
        {purchase.description} · {formatCents(purchase.total_cents)}
      </Text>
      <Text style={s.text}>
        {card.name} · {displayDate(purchase.purchased_on)} ·{' '}
        {purchase.installments === 1
          ? 'À vista'
          : purchase.installments + ' parcelas'}
      </Text>
      <Text style={s.text}>
        A compra sairá de Movimentos e todas as suas parcelas serão excluídas
        permanentemente. Se houver uma conta vinculada, ela voltará a ficar
        pendente.
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.remove}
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
        A exclusão é permanente e altera o resumo financeiro. Se houver uma
        conta vinculada, ela voltará a ficar pendente.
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
