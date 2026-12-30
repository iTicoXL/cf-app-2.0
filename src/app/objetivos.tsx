import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { displayDate, dueDates, today } from '../features/bills/dates';
import { formatCents, parseCents } from '../utils/money';
import {
  progress,
  limit,
  type Goal,
  type Contribution,
} from '../features/goals/progress';
import { useOptions, type Option } from '../features/transactions/useOptions';
import {
  changeGoal,
  removeEntry,
  loadGoals,
  saveGoal,
  saveContribution,
} from '../features/goals/store';

type Editor =
  | { kind: 'goal'; goal?: Goal }
  | {
      kind: 'entry';
      goal: Goal;
      entry?: Contribution;
      withdrawal: boolean;
      saved: number;
    };
type Confirmation = {
  goal: Goal;
  action: 'archive' | 'remove' | 'erase';
  entry?: Contribution;
  note: string;
};
function failure(error: unknown) {
  const message = (error as { message?: string })?.message;
  if (message === 'goal_insufficient')
    return 'Saldo insuficiente no objetivo. Confira os valores e as datas dos resgates.';
  if (message === 'goal_not_empty')
    return 'Resgate o saldo do objetivo antes de excluí-lo.';
  if (message === 'goal_inactive')
    return 'Reative o objetivo antes de movimentá-lo.';
  return 'Não foi possível confirmar a alteração. Confira a conexão e o histórico antes de repetir.';
}

function Action({
  label,
  run,
  primary = false,
  disabled = false,
}: {
  label: string;
  run: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={run}
      style={({ pressed }) => [
        s.action,
        primary && s.primary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[s.link, primary && { color: theme.background }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  change,
  kind,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  kind: 'money' | 'date' | 'name';
}) {
  function onChange(text: string) {
    if (kind !== 'date') return change(text);
    const digits = text.replace(/\D/g, '').slice(0, 8);
    change(
      [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
        .filter(Boolean)
        .join('/'),
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.text}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={s.input}
        value={value}
        onChangeText={onChange}
        maxLength={kind === 'name' ? 80 : kind === 'date' ? 10 : 18}
        keyboardType={
          kind === 'money'
            ? 'decimal-pad'
            : kind === 'date'
              ? 'number-pad'
              : 'default'
        }
        placeholderTextColor={theme.muted}
        placeholder={
          kind === 'name'
            ? 'Ex. Viagem'
            : kind === 'money'
              ? '0,00'
              : 'DD/MM/AAAA'
        }
      />
    </View>
  );
}

const decimal = (v?: number) =>
  v === undefined ? '' : String(v).padStart(3, '0').replace(/(..)$/, ',$1');

function Form({
  editor,
  accounts,
  close,
}: {
  editor: Editor;
  accounts: Option[];
  close: (message?: string) => void;
}) {
  const { goal } = editor;
  const adding = editor.kind === 'entry';
  const entry = adding ? editor.entry : undefined;
  const withdrawal = adding && editor.withdrawal;
  const operation = withdrawal ? 'resgate' : 'aporte';
  const [description, setDescription] = useState(goal?.description ?? '');
  const [account, setAccount] = useState(entry?.account_id ?? '');
  const [name, setName] = useState(goal?.name ?? '');
  const [amount, setAmount] = useState(
    decimal(adding ? entry?.amount_cents : goal?.target_cents),
  );
  const [initial, setInitial] = useState(decimal(goal?.initial_cents));
  const [date, setDate] = useState(
    displayDate(
      adding ? (entry?.contributed_on ?? today()) : (goal?.deadline ?? ''),
    ),
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;
    const value = parseCents(amount);
    const start = parseCents(initial.trim() || '0');
    const iso = dueDates(date, 1)[0];
    if (!adding && !name.trim()) return setError('Informe o nome do objetivo.');
    if (!value || value < 0 || value > limit)
      return setError(
        'Informe um valor positivo até ' + formatCents(limit) + '.',
      );
    if (!adding && (start === null || start < 0 || start > limit))
      return setError(
        'Confira o saldo inicial. Use zero se ainda não começou.',
      );
    if ((adding || date.trim()) && !iso)
      return setError('Use uma data válida em DD/MM/AAAA.');
    if (adding && iso > today()) return setError('A data não pode ser futura.');
    if (adding && !entry && !account)
      return setError('Selecione a conta bancária.');
    if (
      adding &&
      withdrawal &&
      value > editor.saved + (entry?.amount_cents ?? 0)
    )
      return setError('O valor supera o saldo disponível para resgate.');
    setBusy(true);
    try {
      if (adding)
        await saveContribution(
          editor.goal.id,
          value,
          iso,
          account,
          withdrawal,
          entry?.id,
        );
      else
        await saveGoal(
          {
            name: name.trim(),
            description: description.trim() || null,
            target_cents: value,
            initial_cents: start ?? 0,
            deadline: iso ?? null,
          },
          goal?.id,
        );
      close(
        adding
          ? (withdrawal ? 'Resgate salvo em ' : 'Aporte salvo em ') +
              goal?.name +
              '.'
          : 'Objetivo salvo.',
      );
    } catch (error) {
      setBusy(false);
      setError(failure(error));
    }
  }
  return (
    <Screen
      title={
        adding
          ? entry
            ? 'Editar ' + operation
            : 'Novo ' + operation
          : goal
            ? 'Editar objetivo'
            : 'Novo objetivo'
      }
    >
      <View style={s.card}>
        {adding ? (
          <>
            <Text style={s.title}>{goal?.name}</Text>
            <Text style={s.info}>Acumulado · {formatCents(editor.saved)}</Text>
            {entry ? (
              <Text style={s.info}>
                {entry.account_id
                  ? 'Conta · ' +
                    (accounts.find((a) => a.id === account)?.name ??
                      'Vinculada')
                  : 'Aporte antigo sem vínculo bancário'}
              </Text>
            ) : (
              <>
                <Text style={s.text}>
                  {withdrawal ? 'Conta de destino' : 'Conta de origem'}
                </Text>
                {!accounts.length && (
                  <Text style={s.info}>
                    É preciso ter uma conta bancária cadastrada.
                  </Text>
                )}
                <View style={s.row}>
                  {accounts.map((a) => (
                    <Action
                      key={a.id}
                      label={(account === a.id ? '✓ ' : '') + a.name}
                      primary={account === a.id}
                      run={() => setAccount(a.id)}
                    />
                  ))}
                </View>
              </>
            )}
          </>
        ) : (
          <Field
            kind="name"
            label="Nome do objetivo"
            value={name}
            change={setName}
          />
        )}
        <Field
          kind="money"
          label={
            adding ? 'Valor do ' + operation + ' (R$)' : 'Valor da meta (R$)'
          }
          value={amount}
          change={setAmount}
        />
        {!adding && (
          <>
            <Text style={s.text}>Descrição (opcional)</Text>
            <TextInput
              accessibilityLabel="Descrição do objetivo"
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={500}
              style={s.input}
              placeholder="Ex. Minha reserva para emergências"
              placeholderTextColor={theme.muted}
            />
            <Field
              kind="money"
              label="Saldo inicial (R$)"
              value={initial}
              change={setInitial}
            />
            <Text style={s.info}>
              Quanto você já tinha guardado antes do primeiro aporte registrado
              aqui.
            </Text>
          </>
        )}
        <Field
          kind="date"
          label={adding ? 'Data do ' + operation : 'Prazo (opcional)'}
          value={date}
          change={setDate}
        />
        <Text style={s.info}>
          {!adding
            ? 'O saldo inicial não movimenta sua conta. Use um aporte para transferir dinheiro.'
            : entry && !entry.account_id
              ? 'Editar este registro antigo não altera a conta bancária.'
              : entry
                ? 'A edição recalcula a movimentação original na conta vinculada.'
                : withdrawal
                  ? 'O valor sai do objetivo e volta para a conta selecionada.'
                  : 'O valor sai da conta selecionada e entra no objetivo.'}
        </Text>
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        <Action
          primary
          disabled={busy}
          label={
            busy
              ? 'Salvando…'
              : adding
                ? 'Salvar ' + operation
                : 'Salvar objetivo'
          }
          run={submit}
        />
        <Action label="Cancelar" disabled={busy} run={() => close()} />
      </View>
    </Screen>
  );
}

function Card({
  goal,
  entries,
  accounts,
  confirm,
  edit,
}: {
  goal: Goal;
  entries: Contribution[];
  accounts: Option[];
  confirm: (c: Confirmation) => void;
  edit: (editor: Editor) => void;
}) {
  const [visible, setVisible] = useState(0);
  const { saved, remaining, percent, status } = progress(
    goal,
    entries,
    today(),
  );
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title}>{goal.name}</Text>
        <Text style={status === 'Prazo vencido' ? s.error : s.good}>
          {status}
        </Text>
      </View>
      {!!goal.description && <Text style={s.text}>{goal.description}</Text>}
      {goal.deadline && (
        <Text style={s.info}>Prazo · {displayDate(goal.deadline)}</Text>
      )}
      <View style={s.row}>
        <Text style={s.text}>
          {formatCents(saved)} de {formatCents(goal.target_cents)}
        </Text>
        <Text style={s.good}>{String(percent).replace('.', ',')}%</Text>
      </View>
      <View
        style={s.track}
        accessibilityRole="progressbar"
        accessibilityLabel={goal.name}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <View
          style={{
            width: (percent + '%') as `${number}%`,
            height: 8,
            backgroundColor: '#72DEBC',
          }}
        />
      </View>
      <Text style={s.info}>Faltam {formatCents(remaining)}</Text>
      <View style={s.row}>
        {!goal.archived && (
          <>
            <Action
              label="Resgatar"
              disabled={saved <= 0}
              run={() => edit({ kind: 'entry', goal, withdrawal: true, saved })}
            />
            <Action
              label="+ Aporte"
              primary
              run={() =>
                edit({ kind: 'entry', goal, withdrawal: false, saved })
              }
            />
            <Action
              label="Editar objetivo"
              run={() => edit({ kind: 'goal', goal })}
            />
          </>
        )}
        <Action
          label={goal.archived ? 'Reativar' : 'Arquivar'}
          run={() =>
            confirm({
              goal,
              action: 'archive',
              note: goal.archived
                ? 'O objetivo voltará para as metas ativas.'
                : 'O saldo e o histórico serão preservados. Reative para fazer aportes ou resgates.',
            })
          }
        />
        <Action
          label="Excluir objetivo"
          disabled={saved > 0 && entries.some((e) => e.account_id)}
          run={() =>
            confirm({
              goal,
              action: 'remove',
              note: 'O objetivo sairá da lista em definitivo. Movimentações bancárias anteriores serão preservadas. Nenhum valor será transferido.',
            })
          }
        />
        {saved > 0 && entries.some((e) => e.account_id) && (
          <Text style={s.info}>
            Para excluir, resgate primeiro o saldo do objetivo.
          </Text>
        )}
      </View>
      <Action
        label={
          visible ? 'Fechar histórico' : 'Histórico (' + entries.length + ')'
        }
        run={() => setVisible(visible ? 0 : 10)}
      />
      {visible > 0 && (
        <>
          <Text style={s.info}>
            Saldo inicial · {formatCents(goal.initial_cents)}
          </Text>
          {!entries.length && (
            <Text style={s.info}>Nenhum aporte registrado.</Text>
          )}
          {entries.slice(0, visible).map((entry) => (
            <View key={entry.id} style={s.row}>
              <Text style={s.text}>
                {entry.withdrawal ? 'Resgate' : 'Aporte'} ·{' '}
                {entry.account_id
                  ? accounts.find((a) => a.id === entry.account_id)?.name
                  : 'Sem conta'}{' '}
                · {displayDate(entry.contributed_on)} ·{' '}
                {formatCents(entry.amount_cents)}
              </Text>
              {!goal.archived && (
                <>
                  <Action
                    label="Editar"
                    run={() =>
                      edit({
                        kind: 'entry',
                        goal,
                        entry,
                        withdrawal: entry.withdrawal,
                        saved,
                      })
                    }
                  />
                  <Action
                    label="Excluir"
                    run={() =>
                      confirm({
                        goal,
                        entry,
                        action: 'erase',
                        note:
                          'Excluir ' +
                          (entry.withdrawal ? 'resgate' : 'aporte') +
                          ' de ' +
                          formatCents(entry.amount_cents) +
                          ' em ' +
                          displayDate(entry.contributed_on) +
                          '? ' +
                          (entry.account_id
                            ? 'O lançamento sairá de Movimentos e o valor será ' +
                              (entry.withdrawal
                                ? 'debitado de '
                                : 'devolvido a ') +
                              accounts.find((a) => a.id === entry.account_id)
                                ?.name +
                              '.'
                            : 'O registro antigo não tem efeito bancário.'),
                      })
                    }
                  />
                </>
              )}
            </View>
          ))}
          {visible < entries.length && (
            <Action
              label="Ver mais aportes"
              run={() => setVisible(visible + 10)}
            />
          )}
        </>
      )}
    </View>
  );
}

export default function Goals() {
  const [editor, edit] = useState<Editor>();
  const [archived, setArchived] = useState(false);
  const [pending, confirm] = useState<Confirmation>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accounts = useOptions('accounts');
  async function apply() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      if (pending.action === 'erase' && pending.entry)
        await removeEntry(pending.entry);
      else await changeGoal(pending.goal, pending.action === 'remove');
      setNotice(
        pending.action === 'erase'
          ? 'Lançamento excluído.'
          : pending.action === 'remove'
            ? 'Objetivo excluído.'
            : pending.goal.archived
              ? 'Objetivo reativado.'
              : 'Objetivo arquivado.',
      );
      confirm(undefined);
      refresh();
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  const [version, reload] = useState(0);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadGoals>>>();
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    loadGoals(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);
  function refresh() {
    setRows(undefined);
    setFailed(false);
    reload((n) => n + 1);
  }
  if (pending)
    return (
      <Screen title={pending.goal.name}>
        <View style={s.card}>
          <Text style={s.text}>{pending.note}</Text>
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            primary
            label={
              busy
                ? 'Aguarde…'
                : pending.action === 'archive'
                  ? pending.goal.archived
                    ? 'Reativar'
                    : 'Arquivar'
                  : 'Confirmar exclusão'
            }
            disabled={busy}
            run={apply}
          />
          <Action
            label="Cancelar"
            disabled={busy}
            run={() => {
              confirm(undefined);
              setError('');
            }}
          />
        </View>
      </Screen>
    );
  if (editor)
    return (
      <Form
        editor={editor}
        accounts={accounts.options}
        close={(message) => {
          edit(undefined);
          setNotice(message ?? '');
          if (message) refresh();
        }}
      />
    );
  return (
    <Screen title="Minhas metas">
      <View style={{ gap: 16 }}>
        {!!notice && <Text style={s.good}>{notice}</Text>}
        {failed || accounts.failed ? (
          <>
            <Text style={s.error}>
              Não foi possível carregar as metas. Verifique a conexão e se a
              migração de objetivos foi aplicada.
            </Text>
            <Action
              label="Tentar novamente"
              run={() => {
                refresh();
                accounts.reload();
              }}
            />
          </>
        ) : !rows || accounts.loading ? (
          <Text style={s.info}>Carregando metas…</Text>
        ) : (
          <>
            {!rows.length && (
              <Text style={s.info}>
                Defina quanto quer guardar para uma viagem, uma reserva ou outro
                objetivo e acompanhe cada aporte.
              </Text>
            )}
            <View style={s.row}>
              <Action
                label="Ativos"
                primary={!archived}
                run={() => setArchived(false)}
              />
              <Action
                label="Arquivados"
                primary={archived}
                run={() => setArchived(true)}
              />
            </View>
            {archived && !rows.some((r) => r.goal.archived) && (
              <Text style={s.info}>Nenhum objetivo arquivado.</Text>
            )}
            {!archived && (
              <Action
                primary
                label="+ Novo objetivo"
                run={() => edit({ kind: 'goal' })}
              />
            )}
            {rows
              .filter((row) => row.goal.archived === archived)
              .map((row) => (
                <Card
                  accounts={accounts.options}
                  confirm={confirm}
                  key={row.goal.id}
                  {...row}
                  edit={edit}
                />
              ))}
          </>
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: theme.card, borderRadius: 18, padding: 16, gap: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: { color: 'white', fontSize: 21, fontWeight: 'bold', flexShrink: 1 },
  info: { color: theme.muted, fontSize: 15, lineHeight: 21 },
  text: { color: 'white', fontSize: 16 },
  good: { color: '#72DEBC', fontWeight: '600', fontSize: 16 },
  error: { color: '#FFADA9', fontSize: 16 },
  track: { backgroundColor: '#405674', borderRadius: 6, overflow: 'hidden' },
  action: {
    borderRadius: 12,
    minHeight: 46,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#43607F',
  },
  primary: { backgroundColor: theme.accent },
  link: { fontWeight: 'bold', color: theme.accent, fontSize: 15 },
  input: {
    color: 'white',
    backgroundColor: theme.background,
    borderRadius: 10,
    padding: 12,
    fontSize: 17,
    minHeight: 48,
  },
});
