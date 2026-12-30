import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useCardLimits } from './useCardLimits';
import { LimitPreview } from './LimitSummary';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../../components/Screen';
import { supabase } from '../../services/supabase';
import { formatCents, parseCents } from '../../utils/money';
import { displayDate, dueDates, today } from '../bills/dates';
import { optionsFor } from '../categories/names';
import { useOptions } from '../transactions/useOptions';
import type { Card } from './card';
import { schedule } from './installments';
import { preparePurchase } from './purchase';
import { ReimbursementFields } from './ReimbursementFields';
import { BillPicker } from '../bills/BillPicker';
import { billValue, billError, type Bill } from '../bills/links';

type Purchase = Pick<Card, 'id' | 'closing_day' | 'due_day'> & {
  description: string;
  total_cents: number;
  installments: number;
  purchased_on: string;
  responsible: string | null;
  reimbursement_cents: number;
  categories: { name: string };
};
const missing = 'Aplique a migração de compras no Supabase e tente novamente.';
function Button({
  title,
  run,
  disabled = false,
  primary = false,
}: {
  title: string;
  run: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={run}
      style={[
        s.button,
        primary && { backgroundColor: theme.accent },
        disabled && { opacity: 0.55 },
      ]}
    >
      <Text style={[s.link, primary && { color: theme.background }]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Schedule({ rows }: { rows: ReturnType<typeof schedule> }) {
  const [expanded, setExpanded] = useState(false);
  const compact = rows.length > 5 && !expanded;
  const visible = compact ? [rows[0], rows[rows.length - 1]] : rows;
  return (
    <View style={s.panel}>
      <Text style={s.title}>Parcelas e vencimentos</Text>
      {compact && <Text style={s.info}>Primeira e última parcela</Text>}
      {visible.map((row) => (
        <View key={row.installment_no} style={{ gap: 4 }}>
          <Text style={s.label}>
            {row.installment_no}/{rows.length} · {formatCents(row.amount_cents)}
          </Text>
          <Text style={s.info}>
            Fecha {displayDate(row.closes_on)} · Vence {displayDate(row.due_on)}
          </Text>
        </View>
      ))}
      {rows.length > 5 && (
        <Button
          title={expanded ? 'Recolher' : 'Ver todas as parcelas'}
          run={() => setExpanded(!expanded)}
        />
      )}
    </View>
  );
}

function History({ card }: { card: Card }) {
  const [items, setItems] = useState<Purchase[]>([]);
  const [page, setPage] = useState(0);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  function loadPage(next: number) {
    setLoading(true);
    setError('');
    setOpen('');
    if (next === page) retry((n) => n + 1);
    else setPage(next);
  }
  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      setError('');
      retry((n) => n + 1);
    }, []),
  );
  useEffect(() => {
    if (!attempt) return;
    const ctrl = new AbortController();
    supabase
      ?.from('card_purchases')
      .select(
        'id,description,total_cents,installments,purchased_on,responsible,reimbursement_cents,closing_day,due_day,categories(name)',
      )
      .eq('card_id', card.id)
      .order('purchased_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(page * 10, page * 10 + 10)
      .abortSignal(ctrl.signal)
      .returns<Purchase[]>()
      .then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        setLoading(false);
        if (error)
          setError(
            error.code === 'PGRST205' ? missing : 'Falha ao consultar compras.',
          );
        setItems(data ?? []);
      });
    return () => ctrl.abort();
  }, [card.id, page, attempt]);
  if (loading) return <Text style={s.info}>Carregando compras…</Text>;
  if (error)
    return (
      <>
        <Text style={s.error}>{error}</Text>
        <Button title="Tentar novamente" run={() => loadPage(page)} />
      </>
    );
  return (
    <>
      <Text style={s.title}>Histórico de compras</Text>
      {!items.length && <Text style={s.info}>Nenhuma compra registrada.</Text>}
      {items.slice(0, 10).map((p) => (
        <View key={p.id} style={s.panel}>
          <Text style={s.title}>{p.description}</Text>
          <Text style={s.label}>
            {formatCents(p.total_cents)} ·{' '}
            {p.installments === 1 ? 'À vista' : p.installments + ' parcelas'}
          </Text>
          <Text style={s.info}>
            {displayDate(p.purchased_on)} · {p.categories.name}
          </Text>
          <Text style={s.info}>Responsável: {p.responsible ?? 'Eu'}</Text>
          {!!p.reimbursement_cents && (
            <Link
              style={s.link}
              href={{ pathname: '/reembolsos', params: { id: p.id } }}
            >
              Ver reembolso · {formatCents(p.reimbursement_cents)}
            </Link>
          )}
          <View style={s.wrap}>
            {(['editar', 'excluir'] as const).map((acao) => (
              <Link
                key={acao}
                style={[s.link, acao === 'excluir' && s.error]}
                href={{
                  pathname: '/movimentacao',
                  params: { id: 'card-' + p.id, acao },
                }}
              >
                {acao === 'editar' ? 'Editar compra' : 'Excluir compra'}
              </Link>
            ))}
          </View>
          <Button
            title={open === p.id ? 'Ocultar detalhes' : 'Ver vencimentos'}
            run={() => setOpen(open === p.id ? '' : p.id)}
          />
          {open === p.id && (
            <Schedule
              rows={schedule(p, p.purchased_on, p.total_cents, p.installments)}
            />
          )}
        </View>
      ))}
      {page > 0 && <Button title="Anterior" run={() => loadPage(page - 1)} />}
      {items.length > 10 && (
        <Button title="Próxima página" run={() => loadPage(page + 1)} />
      )}
    </>
  );
}

export type StoredPurchase = Purchase & {
  category_id: string;
  notes: string | null;
  revision: number;
  credit_cards: Card;
};

export function Form({
  card: original,
  purchase,
  saved,
  close,
}: {
  card: Card;
  purchase?: StoredPurchase;
  saved: () => void;
  close: () => void;
}) {
  const categories = useOptions('categories');
  const options = optionsFor(categories.options, 'despesa');
  const active = useCardLimits(true, true);
  const [cardId, setCardId] = useState(original.id);
  const choices = [
    original,
    ...active.cards.filter((c) => !c.archived && c.id !== original.id),
  ];
  const card = choices.find((c) => c.id === cardId) ?? original;
  const limit = active.cards.find((c) => c.id === cardId);
  const [category, select] = useState(purchase?.category_id ?? '');
  const [description, setDescription] = useState(purchase?.description ?? '');
  const [value, setValue] = useState(() =>
    purchase
      ? String(purchase.total_cents).padStart(3, '0').replace(/(..)$/, ',$1')
      : '',
  );
  const [date, setDate] = useState(() =>
    displayDate(purchase?.purchased_on ?? today()),
  );
  const [parts, setParts] = useState(String(purchase?.installments ?? 1));
  const [person, setPerson] = useState(purchase?.responsible ?? '');
  const [share, setShare] = useState<string | null>(() =>
    purchase?.reimbursement_cents
      ? String(purchase.reimbursement_cents)
          .padStart(3, '0')
          .replace(/(..)$/, ',$1')
      : null,
  );
  const [notes, setNotes] = useState(purchase?.notes ?? '');
  const [bill, setBill] = useState<Bill | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cents = parseCents(value);
  const iso = dueDates(date, 1)[0];
  const count = /^\d{1,3}$/.test(parts) ? Number(parts) : 0;
  const rows = iso && cents ? schedule(card, iso, cents, count) : [];
  async function save() {
    if (!supabase || busy) return;
    if (card.id !== cardId) return setError('Selecione novamente o cartão.');
    const { record, error: issue } = preparePurchase({
      card,
      description,
      total: cents,
      date: iso,
      count,
      category: options.find((c) => c.id === category)?.id ?? '',
      person,
      reimbursement: share === null ? undefined : parseCents(share),
      notes,
      originalCardId: purchase?.credit_cards.id,
    });
    if (!record) return setError(issue);
    setBusy(true);
    setError('');
    try {
      const table = supabase.from('card_purchases');
      const { error } = purchase
        ? await table
            .update(record)
            .eq('id', purchase.id)
            .eq('revision', purchase.revision)
            .select('id')
            .single()
        : await table.insert({
            ...record,
            ...(bill ? { bill_id: bill.id } : {}),
          });
      if (bill && billError(error)) return setError(billError(error));
      if (error?.code === 'PGRST116')
        return setError(
          'A compra foi alterada ou excluída. Volte ao histórico e confira.',
        );
      if (error?.code === 'PGRST205') return setError(missing);
      if (error?.message === 'purchase_has_receipts')
        return setError(
          'Há reembolsos registrados. Mantenha o responsável e a data e confira o valor já recebido.',
        );
      if (error?.message === 'invoice_has_payment')
        return setError(
          'Esta compra tem parcela em fatura com pagamento. Mantenha o cartão, o valor, a data e o número de parcelas.',
        );
      if (error?.code === '23514')
        return setError(
          'O cartão ou a categoria mudou. Volte aos cartões e confira os dados.',
        );
      if (error) throw error;
      saved();
    } catch {
      setError(
        'Não foi possível confirmar a compra. Confira o histórico antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  const field = {
    style: s.input,
    placeholderTextColor: theme.muted,
    editable: !busy,
  };
  return (
    <>
      <Text style={s.title}>{purchase ? 'Editar compra' : 'Nova compra'}</Text>
      {purchase && (
        <>
          <Text style={s.label}>Cartão de crédito</Text>
          <View style={s.wrap}>
            {choices.map((c) => (
              <Pressable
                key={c.id}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityState={{ checked: c.id === cardId }}
                style={[
                  s.button,
                  {
                    backgroundColor:
                      c.id === cardId ? theme.accent : theme.card,
                  },
                ]}
                onPress={() => setCardId(c.id)}
              >
                <Text
                  style={{
                    color: c.id === cardId ? theme.background : 'white',
                  }}
                >
                  {c.name}
                  {c.archived ? ' (arquivado)' : ''}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.info}>
            Manter o cartão preserva os dias de fechamento e vencimento da
            compra. Trocar de cartão usa o calendário do novo cartão.
          </Text>
        </>
      )}
      <Text style={s.info}>
        No dia do fechamento, a compra entra na próxima fatura. O saldo bancário
        não muda agora.
      </Text>
      {!purchase && (
        <BillPicker
          disabled={busy}
          bill={bill}
          choose={(b) => {
            setBill(b);
            setError('');
            if (!b) return;
            if (!description.trim()) setDescription(b.name);
            if (!value.trim()) setValue(billValue(b));
            if (!category) select(b.category_id ?? '');
          }}
        />
      )}
      <Text style={s.label}>Descrição</Text>
      <TextInput
        {...field}
        accessibilityLabel="Descrição"
        maxLength={200}
        placeholder="Ex. Mercado"
        value={description}
        onChangeText={setDescription}
      />
      <Text style={s.label}>Valor total (R$)</Text>
      <TextInput
        {...field}
        accessibilityLabel="Valor total"
        keyboardType="decimal-pad"
        placeholder="150,00"
        value={value}
        onChangeText={setValue}
      />
      {active.status === 'failed' ? (
        <Button
          title="Falha ao consultar limite. Tentar novamente"
          run={active.reload}
        />
      ) : active.status === 'loading' ? (
        <Text style={s.info}>Consultando limite…</Text>
      ) : limit ? (
        <LimitPreview
          card={limit}
          amount={cents}
          previous={
            purchase && cardId === original.id ? purchase.total_cents : 0
          }
        />
      ) : (
        <Text style={s.error}>Cartão indisponível.</Text>
      )}
      <Text style={s.label}>Data da compra</Text>
      <TextInput
        {...field}
        accessibilityLabel="Data da compra"
        keyboardType="number-pad"
        placeholder="DD/MM/AAAA"
        value={date}
        onChangeText={(v) =>
          setDate(
            v
              .replace(/\D/g, '')
              .slice(0, 8)
              .replace(/^(\d{2})(\d)/, '$1/$2')
              .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2'),
          )
        }
      />
      <Text style={s.label}>Número de parcelas (1 para à vista)</Text>
      <TextInput
        {...field}
        accessibilityLabel="Número de parcelas"
        keyboardType="number-pad"
        maxLength={3}
        value={parts}
        onChangeText={setParts}
      />
      <Text style={s.label}>Categoria</Text>
      {categories.loading ? (
        <Text style={s.info}>Carregando…</Text>
      ) : categories.failed ? (
        <Button title="Tentar carregar categorias" run={categories.reload} />
      ) : (
        <View style={s.wrap}>
          {options.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: category === c.id }}
              disabled={busy}
              onPress={() => select(c.id)}
              style={[
                s.button,
                {
                  backgroundColor:
                    category === c.id ? theme.accent : theme.card,
                },
              ]}
            >
              <Text
                style={{
                  color: category === c.id ? theme.background : 'white',
                }}
              >
                {c.name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!busy && (
        <Link style={s.link} href="/categorias">
          Gerenciar categorias
        </Link>
      )}
      <Text style={s.label}>
        {share === null
          ? 'Responsável (opcional)'
          : 'Responsável pelo reembolso'}
      </Text>
      <TextInput
        {...field}
        accessibilityLabel="Responsável"
        placeholder="Em branco para compra própria"
        maxLength={100}
        value={person}
        onChangeText={setPerson}
      />
      <ReimbursementFields
        value={share}
        change={setShare}
        total={cents}
        disabled={busy}
      />
      <Text style={s.label}>Observações (opcional)</Text>
      <TextInput
        {...field}
        multiline
        accessibilityLabel="Observações"
        value={notes}
        onChangeText={setNotes}
      />
      {!!rows.length && (
        <>
          <Text style={s.info}>
            {count === 1 ? 'À vista' : count + ' parcelas'} · Total{' '}
            {formatCents(cents!)}
          </Text>
          <Schedule rows={rows} />
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <Button
        title={
          busy
            ? 'Salvando…'
            : purchase
              ? 'Salvar alterações'
              : 'Registrar compra'
        }
        primary
        disabled={busy || categories.loading || categories.failed}
        run={save}
      />
      <Button title="Cancelar" disabled={busy} run={close} />
    </>
  );
}

export function Purchases({
  card,
  create,
  close,
}: {
  card: Card;
  create: boolean;
  close: () => void;
}) {
  const [form, setForm] = useState(create);
  const [notice, setNotice] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      {form ? (
        <Form
          card={card}
          close={close}
          saved={() => {
            setForm(false);
            setNotice(true);
          }}
        />
      ) : (
        <>
          <Button title="Voltar aos cartões" run={close} />
          {notice && (
            <Text accessibilityLiveRegion="polite" style={{ color: '#72DEBC' }}>
              Compra registrada.
            </Text>
          )}
          {!card.archived && (
            <Button
              primary
              title="+ Nova compra"
              run={() => {
                setNotice(false);
                setForm(true);
              }}
            />
          )}
          <History card={card} />
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    backgroundColor: theme.card,
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  title: { fontSize: 20, fontWeight: 'bold', color: 'white' },
  label: { fontSize: 16, fontWeight: '600', color: 'white' },
  info: { color: theme.muted, lineHeight: 21 },
  input: {
    backgroundColor: theme.card,
    color: 'white',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },
  button: {
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  link: { color: theme.accent, fontWeight: 'bold', paddingVertical: 10 },
  error: { color: '#FFADA9' },
});
