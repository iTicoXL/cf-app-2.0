import { useCardLimits } from '../../features/cards/useCardLimits';
import { LimitSummary } from '../../features/cards/LimitSummary';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Purchases } from '../../features/cards/Purchases';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen, theme } from '../../components/Screen';
import { cardDraft, prepareCard, type Card } from '../../features/cards/card';
import { supabase } from '../../services/supabase';
import { formatCents, parseCents } from '../../utils/money';

const columns = 'id,name,bank_name,limit_cents,closing_day,due_day,archived';
const fields = [
  ['name', 'Nome do cartão', 'Ex. Principal', 'default'],
  ['bank', 'Banco emissor', 'Ex. Banco do Brasil', 'default'],
  ['limit', 'Limite total (R$)', '2.500,00', 'decimal-pad'],
  ['closing', 'Dia de fechamento', '25', 'number-pad'],
  ['due', 'Dia de vencimento', '05', 'number-pad'],
] as const;
const empty = { name: '', bank: '', limit: '', closing: '', due: '' };

function CardForm({
  close,
  card,
  saved,
}: {
  close: () => void;
  card?: Card;
  saved: (card: Card) => void;
}) {
  const [draft, setDraft] = useState(() => (card ? cardDraft(card) : empty));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (!supabase || saving) return;
    const { record, error: issue } = prepareCard(
      draft.name,
      draft.bank,
      parseCents(draft.limit),
      draft.closing,
      draft.due,
    );
    if (!record) return setError(issue);
    setSaving(true);
    setError('');
    try {
      const table = supabase.from('credit_cards');
      const query = card
        ? table.update(record).eq('id', card.id)
        : table.insert(record);
      const { data, error } = await query.select(columns).single();
      if (error?.code === '23505')
        return setError(
          'Você já tem um cartão com esse nome. Escolha outro nome.',
        );
      if (error || !data) throw error;
      saved(data);
    } catch {
      setError(
        'Não foi possível salvar o cartão. Atualize a lista antes de tentar novamente.',
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={s.panel}>
      <Text style={s.title}>{card ? 'Editar cartão' : 'Novo cartão'}</Text>
      <Text style={s.info}>
        Use um apelido para identificar o cartão. Não informe o número, a senha
        ou o código de segurança.
      </Text>
      {fields.map(([key, label, placeholder, keyboardType]) => (
        <View key={key} style={{ gap: 6 }}>
          <Text style={s.label}>{label}</Text>
          <TextInput
            accessibilityLabel={label}
            style={s.input}
            editable={!saving}
            keyboardType={keyboardType}
            maxLength={keyboardType === 'number-pad' ? 2 : 100}
            placeholder={placeholder}
            placeholderTextColor="#96A9C5"
            value={draft[key]}
            onChangeText={(value) =>
              setDraft((prev) => ({ ...prev, [key]: value }))
            }
          />
        </View>
      ))}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={saving}
        onPress={save}
        style={s.button}
      >
        <Text style={s.action}>
          {saving ? 'Salvando…' : card ? 'Salvar alterações' : 'Salvar cartão'}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving} onPress={close}>
        <Text style={s.link}>Cancelar</Text>
      </Pressable>
    </View>
  );
}

type Action =
  { type: 'new' } | { type: 'edit' | 'delete' | 'toggle'; card: Card };

export default function Cartoes() {
  const [purchases, setPurchases] = useState<{
    card: Card;
    create: boolean;
  } | null>(null);
  const { cards, status, reload } = useCardLimits(true, true);
  const [action, setAction] = useState<Action | null>(null);
  const [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const visible = cards.filter((card) => card.archived === archived);
  function finish(message: string, card?: Card) {
    reload();
    if (card && action?.type !== 'toggle') setArchived(card.archived);
    setAction(null);
    setNotice(message);
  }
  async function confirm() {
    if (
      !supabase ||
      busy ||
      !action ||
      action.type === 'new' ||
      action.type === 'edit'
    )
      return;
    const { card, type } = action;
    setBusy(true);
    setError('');
    try {
      const table = supabase.from('credit_cards');
      const query =
        type === 'delete'
          ? table.delete()
          : table.update({ archived: !card.archived });
      const { data, error } = await query
        .eq('id', card.id)
        .eq('archived', card.archived)
        .select(columns)
        .single();
      if (error?.code === '23503' || error?.code === '23001')
        return setError(
          card.archived
            ? 'Este cartão tem histórico e deve permanecer arquivado.'
            : 'Este cartão tem histórico. Cancele a exclusão e escolha Arquivar.',
        );
      if (error || !data) throw error;
      if (type === 'delete') finish('Cartão excluído.');
      else
        finish(
          data.archived
            ? 'Cartão arquivado. Consulte a lista de arquivados.'
            : 'Cartão reativado. Consulte a lista de ativos.',
          data,
        );
    } catch {
      setError(
        'Não foi possível confirmar a alteração. Atualize a lista e tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  const [notice, setNotice] = useState('');
  if (!supabase)
    return (
      <Screen title="Cartões">
        <Text style={s.info}>
          Conecte o Supabase para cadastrar cartões de crédito.
        </Text>
      </Screen>
    );
  if (purchases)
    return (
      <Screen title={purchases.card.name}>
        <Purchases
          {...purchases}
          close={() => {
            setPurchases(null);
            setNotice('');
            reload();
          }}
        />
      </Screen>
    );
  return (
    <Screen title="Cartões de crédito">
      {!action && status === 'loading' ? (
        <Text style={s.info}>Carregando cartões…</Text>
      ) : !action && status !== 'ready' ? (
        <>
          <Text style={s.info}>Falha ao consultar cartões e limites.</Text>
          <Pressable accessibilityRole="button" onPress={reload}>
            <Text style={s.link}>Tentar novamente</Text>
          </Pressable>
        </>
      ) : action?.type === 'edit' || action?.type === 'new' ? (
        <CardForm
          card={action.type === 'edit' ? action.card : undefined}
          close={() => setAction(null)}
          saved={(card) =>
            finish(
              action.type === 'new'
                ? 'Cartão cadastrado.'
                : 'Cartão atualizado.',
              card,
            )
          }
        />
      ) : action ? (
        <View style={s.panel}>
          <Text style={s.title}>
            {action.type === 'delete'
              ? 'Excluir'
              : archived
                ? 'Reativar'
                : 'Arquivar'}{' '}
            cartão?
          </Text>
          <Text style={s.label}>
            {action.card.name} · {action.card.bank_name}
          </Text>
          <Text style={s.info}>
            Limite de {formatCents(action.card.limit_cents)}
          </Text>
          <Text style={s.info}>
            {action.type === 'delete'
              ? 'A exclusão é permanente. Cartões com compras ou faturas vinculadas não podem ser excluídos.'
              : archived
                ? 'O cartão voltará à lista de ativos.'
                : 'O cartão sairá da lista de ativos. Você poderá reativá-lo sem perder o histórico.'}
          </Text>
          {!!error && (
            <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={confirm}
            style={[
              s.button,
              action.type === 'delete' && { backgroundColor: '#FFADA9' },
            ]}
          >
            <Text style={s.action}>
              {busy
                ? 'Aguarde…'
                : action.type === 'delete'
                  ? 'Confirmar exclusão'
                  : archived
                    ? 'Reativar cartão'
                    : 'Arquivar cartão'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => setAction(null)}
          >
            <Text style={s.link}>Cancelar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Pressable
            accessibilityRole="button"
            style={s.button}
            onPress={() => {
              setNotice('');
              setAction({ type: 'new' });
            }}
          >
            <Text style={s.action}>+ Novo cartão</Text>
          </Pressable>
          <Link href="/reembolsos" style={s.link}>
            Compras de terceiros e reembolsos
          </Link>
          {!!notice && (
            <Text accessibilityLiveRegion="polite" style={{ color: '#72DEBC' }}>
              {notice}
            </Text>
          )}
          <View style={s.row}>
            {[false, true].map((value) => (
              <Pressable
                key={String(value)}
                accessibilityRole="button"
                accessibilityState={{ selected: value === archived }}
                onPress={() => {
                  setArchived(value);
                  setNotice('');
                }}
                style={value === archived ? s.selected : undefined}
              >
                <Text style={s.link}>
                  {value ? 'Arquivados' : 'Ativos'} (
                  {cards.filter((c) => c.archived === value).length})
                </Text>
              </Pressable>
            ))}
          </View>
          {!visible.length && (
            <Text style={s.info}>
              {archived ? 'Nenhum cartão arquivado.' : 'Nenhum cartão ativo.'}
            </Text>
          )}
          {visible.map((card) => (
            <View key={card.id} style={s.panel}>
              <Text style={s.title}>{card.name}</Text>
              <Text style={s.info}>{card.bank_name}</Text>
              <LimitSummary card={card} />
              <Link
                href={{ pathname: '/faturas', params: { id: card.id } }}
                style={s.link}
              >
                Ver e pagar faturas
              </Link>
              <View style={s.row}>
                <Text style={s.info}>Fecha dia {card.closing_day}</Text>
                <Text style={s.info}>Vence dia {card.due_day}</Text>
              </View>
              {!card.archived && (
                <Pressable
                  accessibilityRole="button"
                  style={s.button}
                  onPress={() => setPurchases({ card, create: true })}
                >
                  <Text style={s.action}>+ Nova compra</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => setPurchases({ card, create: false })}
              >
                <Text style={s.link}>Histórico de compras</Text>
              </Pressable>
              <View style={[s.row, { gap: 0, paddingTop: 0 }]}>
                {(['edit', 'toggle', 'delete'] as const).map((type) => (
                  <Pressable
                    key={type}
                    accessibilityRole="button"
                    onPress={() => {
                      setError('');
                      setNotice('');
                      setAction({ type, card });
                    }}
                  >
                    <Text
                      style={[
                        s.link,
                        { paddingHorizontal: 8 },
                        type === 'delete' && { color: '#FFADA9' },
                      ]}
                    >
                      {type === 'edit'
                        ? 'Editar'
                        : type === 'delete'
                          ? 'Excluir'
                          : archived
                            ? 'Reativar'
                            : 'Arquivar'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  selected: {
    backgroundColor: theme.card,
    borderRadius: 12,
    borderBottomWidth: 2,
    borderBottomColor: theme.accent,
  },
  panel: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#324B70',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: '#324B70',
    paddingTop: 14,
  },
  title: { color: 'white', fontSize: 20, fontWeight: 'bold' },
  info: { color: theme.muted, fontSize: 16, lineHeight: 23 },
  label: { color: 'white', fontWeight: '600' },
  amount: { color: '#72DEBC', fontSize: 24, fontWeight: 'bold' },
  input: {
    backgroundColor: theme.background,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    color: 'white',
  },
  button: { backgroundColor: theme.accent, padding: 16, borderRadius: 12 },
  action: {
    color: theme.background,
    fontWeight: 'bold',
    textAlign: 'center',
    fontSize: 16,
  },
  link: {
    color: theme.accent,
    textAlign: 'center',
    padding: 14,
    fontWeight: 'bold',
  },
});
