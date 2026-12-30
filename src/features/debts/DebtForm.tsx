import { useState } from 'react';
import { Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { Action, Field, decimal, s } from '../../components/PlanningFields';
import { formatCents, parseCents } from '../../utils/money';
import { today, displayDate, dueDates } from '../bills/dates';
import type { Option } from '../transactions/useOptions';
import type { Summary, Payment } from './model';
import { pay, saveDebt, remove } from './store';

export type Task =
  | { kind: 'new'; receivable: boolean }
  | { kind: 'edit' | 'pay' | 'remove'; row: Summary; item?: Payment };

export function DebtForm({
  task,
  accounts,
  close,
}: {
  task: Task;
  accounts: Option[];
  close: (message?: string) => void;
}) {
  const row = task.kind === 'new' ? undefined : task.row;
  const debt = row?.debt;
  const incoming =
    task.kind === 'new' ? task.receivable : task.row.debt.receivable;
  const paying = task.kind === 'pay';
  const deleting = task.kind === 'remove';
  const item = task.kind === 'remove' ? task.item : undefined;
  const [person, setPerson] = useState(debt?.person ?? '');
  const [details, setDetails] = useState(debt?.description ?? '');
  const [amount, setAmount] = useState(
    decimal(paying ? row?.remaining : debt?.total_cents),
  );
  const [prior, setPrior] = useState(decimal(debt?.prior_cents));
  const [due, setDue] = useState(displayDate(debt?.due_on ?? ''));
  const [date, setDate] = useState(displayDate(today()));
  const [opening, setOpening] = useState(false);
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name;
  const operation = incoming ? 'recebimento' : 'pagamento';
  const credit = paying ? incoming : !incoming;
  const title = deleting
    ? item
      ? 'Desfazer ' + operation
      : 'Excluir cadastro'
    : paying
      ? 'Registrar ' + operation
      : debt
        ? 'Editar cadastro'
        : incoming
          ? 'Novo valor a receber'
          : 'Nova dívida';

  async function submit() {
    if (busy) return;
    const cents = parseCents(amount);
    const before = opening ? 0 : parseCents(prior.trim() || '0');
    const iso = dueDates(date, 1)[0];
    const deadline = dueDates(due, 1)[0];
    if (!deleting) {
      if (!paying && !person.trim())
        return setError('Informe a pessoa ou instituição.');
      if (!cents || cents < 0 || cents > 999999999999)
        return setError(
          'Informe um valor positivo de até R$ 9.999.999.999,99.',
        );
      if (paying && row && cents > row.remaining)
        return setError('O valor supera o saldo pendente.');
      if (!paying) {
        if (
          before === null ||
          before < 0 ||
          before + (row ? row.paid - row.debt.prior_cents : 0) > cents
        )
          return setError(
            'Confira o valor anterior e as baixas. A soma não pode superar o total.',
          );
        if (due.trim() && !deadline)
          return setError('Informe um vencimento válido em DD/MM/AAAA.');
        if (deadline && deadline < (opening ? iso : (debt?.opened_on ?? '')))
          return setError(
            'O vencimento deve ser a partir da data do empréstimo.',
          );
      }
      if (paying || opening) {
        if (!account) return setError('Escolha uma conta bancária.');
        if (!iso || iso > today() || iso < (debt?.opened_on ?? ''))
          return setError(
            'Use uma data válida até hoje e a partir do empréstimo.',
          );
      }
    }
    setBusy(true);
    try {
      if (deleting && debt) await remove(debt, item);
      else if (paying && debt)
        await pay({
          debt_id: debt.id,
          account_id: account,
          amount_cents: cents!,
          paid_on: iso,
        });
      else
        await saveDebt(
          {
            receivable: incoming,
            person: person.trim(),
            description: details.trim(),
            total_cents: cents!,
            prior_cents: before!,
            due_on: deadline ?? null,
            opening_account: opening ? account : null,
            opened_on: opening ? iso : null,
          },
          debt?.id,
        );
      close(
        deleting
          ? item
            ? 'Baixa desfeita e saldo atualizado.'
            : 'Cadastro excluído.'
          : paying
            ? incoming
              ? 'Recebimento registrado.'
              : 'Pagamento registrado.'
            : 'Cadastro salvo.',
      );
    } catch (e) {
      const issue = e as { message?: string; code?: string };
      setError(
        issue.message === 'overpaid'
          ? 'As baixas superam o valor total. Atualize o cadastro.'
          : issue.code === '23503'
            ? 'Confira os vínculos. Desfaça as baixas antes de excluir.'
            : 'Não foi possível confirmar a alteração. Confira o histórico antes de repetir.',
      );
      setBusy(false);
    }
  }
  return (
    <Screen title={title}>
      <View style={s.card}>
        {(paying || deleting) && debt && (
          <>
            <Text style={s.title}>{person}</Text>
            {!!details && <Text style={s.info}>{details}</Text>}
          </>
        )}
        {deleting && debt ? (
          <Text style={s.text}>
            {item
              ? 'Remover a baixa de ' +
                formatCents(item.amount_cents) +
                ' em ' +
                displayDate(item.paid_on) +
                '? O valor será ' +
                (incoming ? 'descontado de ' : 'devolvido a ') +
                accountName(item.account_id) +
                '.'
              : 'Excluir o registro de ' +
                formatCents(debt.total_cents) +
                '? ' +
                (debt.opening_account
                  ? 'O lançamento inicial será desfeito na conta ' +
                    accountName(debt.opening_account) +
                    '.'
                  : 'O saldo bancário será mantido.')}
          </Text>
        ) : (
          <>
            {paying && row ? (
              <Text style={s.info}>
                Pendente · {formatCents(row.remaining)}. Para dar baixa parcial,
                altere o valor abaixo.
              </Text>
            ) : (
              <>
                <Field
                  label={incoming ? 'Quem deve a você?' : 'A quem você deve?'}
                  kind="name"
                  placeholder="Pessoa ou instituição"
                  value={person}
                  change={setPerson}
                />
                <Field
                  label="Descrição (opcional)"
                  kind="name"
                  placeholder="Ex. Empréstimo para reforma"
                  value={details}
                  change={setDetails}
                />
              </>
            )}
            {!paying && debt?.opening_account ? (
              <Text style={s.info}>
                Empréstimo de {formatCents(debt.total_cents)} vinculado à conta{' '}
                {accountName(debt.opening_account)}. Valor original fixo.
              </Text>
            ) : (
              <Field
                label={
                  paying
                    ? 'Valor do ' + operation + ' (R$)'
                    : 'Valor total (R$)'
                }
                kind="money"
                value={amount}
                change={setAmount}
              />
            )}
            {!paying && (
              <>
                <Field
                  label="Vencimento (opcional)"
                  kind="date"
                  value={due}
                  change={setDue}
                />
                {!debt && (
                  <>
                    <Text style={s.text}>Como registrar o valor inicial?</Text>
                    <Action
                      label="Apenas acompanhar"
                      primary={!opening}
                      run={() => setOpening(false)}
                    />
                    <Action
                      label={
                        incoming
                          ? 'Registrar dinheiro que emprestei'
                          : 'Registrar empréstimo que recebi'
                      }
                      primary={opening}
                      run={() => setOpening(true)}
                    />
                  </>
                )}
                {!opening && !debt?.opening_account && (
                  <>
                    <Field
                      kind="money"
                      label={
                        incoming
                          ? 'Já recebido antes do cadastro (R$)'
                          : 'Já pago antes do cadastro (R$)'
                      }
                      value={prior}
                      change={setPrior}
                    />
                    <Text style={s.info}>
                      O valor inicial e as baixas anteriores não alteram o saldo
                      bancário.
                    </Text>
                  </>
                )}
              </>
            )}
            {(paying || opening) && (
              <>
                <Field
                  kind="date"
                  label={paying ? 'Data do ' + operation : 'Data do empréstimo'}
                  value={date}
                  change={setDate}
                />
                <Text style={s.text}>
                  {credit ? 'Conta de destino' : 'Conta de origem'}
                </Text>
                <View style={s.row}>
                  {accounts.map((a) => (
                    <Action
                      key={a.id}
                      primary={account === a.id}
                      label={(account === a.id ? '✓ ' : '') + a.name}
                      run={() => setAccount(a.id)}
                    />
                  ))}
                </View>
                <Text style={s.info}>
                  {!accounts.length
                    ? 'Cadastre uma conta bancária primeiro.'
                    : (credit
                        ? 'O valor entra na conta.'
                        : 'O valor sai da conta.') +
                      ' Registre aqui apenas se ainda não lançou em Movimentos.'}
                </Text>
              </>
            )}
          </>
        )}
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
              : deleting
                ? 'Confirmar'
                : paying
                  ? title
                  : 'Salvar cadastro'
          }
          run={submit}
        />
        <Action disabled={busy} label="Cancelar" run={() => close()} />
      </View>
    </Screen>
  );
}
