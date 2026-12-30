import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Screen } from '../components/Screen';
import { Action, s } from '../components/PlanningFields';
import { formatCents } from '../utils/money';
import { displayDate } from '../features/bills/dates';
import { useOptions, type Option } from '../features/transactions/useOptions';
import { DebtForm, type Task } from '../features/debts/DebtForm';
import { loadDebts } from '../features/debts/store';
import type { Summary } from '../features/debts/model';

function DebtCard({
  row,
  accounts,
  open,
}: {
  row: Summary;
  accounts: Option[];
  open: (t: Task) => void;
}) {
  const [visible, show] = useState(0);
  const { debt: d, payments, paid, remaining, status } = row;
  const account = (id: string) => accounts.find((a) => a.id === id)?.name;
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title}>{d.person}</Text>
        <Text
          style={status === 'Em atraso' ? s.error : remaining ? s.info : s.good}
        >
          {status}
        </Text>
      </View>
      {!!d.description && <Text style={s.text}>{d.description}</Text>}
      <Text style={s.info}>
        {d.due_on ? 'Vencimento · ' + displayDate(d.due_on) : 'Sem vencimento'}
      </Text>
      <Text style={s.text}>
        {d.receivable ? 'Recebido' : 'Pago'} · {formatCents(paid)} de{' '}
        {formatCents(d.total_cents)}
      </Text>
      <View style={s.track}>
        <View
          style={{
            width: `${Math.min(100, (paid / d.total_cents) * 100)}%`,
            height: 7,
            backgroundColor: '#72DEBC',
          }}
        />
      </View>
      <Text style={s.title}>Pendente · {formatCents(remaining)}</Text>
      {!!remaining && (
        <Action
          primary
          label={d.receivable ? 'Registrar recebimento' : 'Registrar pagamento'}
          run={() => open({ kind: 'pay', row })}
        />
      )}
      <View style={s.row}>
        <Action
          label={
            visible ? 'Ocultar detalhes' : 'Histórico (' + payments.length + ')'
          }
          run={() => show(visible ? 0 : 10)}
        />
        <Action label="Editar" run={() => open({ kind: 'edit', row })} />
      </View>
      {visible > 0 && (
        <>
          {d.opening_account && d.opened_on ? (
            <Text style={s.info}>
              {d.receivable ? 'Emprestei' : 'Empréstimo recebido'} ·{' '}
              {displayDate(d.opened_on)} · {account(d.opening_account)} ·{' '}
              {formatCents(d.total_cents)}
            </Text>
          ) : (
            <Text style={s.info}>
              Antes do cadastro · {formatCents(d.prior_cents)}
            </Text>
          )}
          {payments.slice(0, visible).map((item) => (
            <View key={item.id} style={s.row}>
              <Text style={s.text}>
                {displayDate(item.paid_on)} · {account(item.account_id)} ·{' '}
                {formatCents(item.amount_cents)}
              </Text>
              <Action
                label="Desfazer"
                run={() => open({ kind: 'remove', row, item })}
              />
            </View>
          ))}
          {visible < payments.length && (
            <Action label="Mostrar mais" run={() => show(visible + 10)} />
          )}
          {!payments.length ? (
            <Action
              label="Excluir cadastro"
              run={() => open({ kind: 'remove', row })}
            />
          ) : (
            <Text style={s.info}>
              Para excluir o cadastro, desfaça as baixas primeiro.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

export default function Debts() {
  const [rows, setRows] = useState<Summary[]>();
  const [version, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [incoming, change] = useState(false);
  const [task, open] = useState<Task>();
  const [notice, setNotice] = useState('');
  const accounts = useOptions('accounts');
  useEffect(() => {
    const controller = new AbortController();
    loadDebts(controller.signal)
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
    retry((v) => v + 1);
  }
  if (task)
    return (
      <DebtForm
        accounts={accounts.options}
        task={task}
        close={(message) => {
          open(undefined);
          setNotice(message ?? '');
          if (message) refresh();
        }}
      />
    );
  if (failed || accounts.failed)
    return (
      <Screen>
        <View style={s.card}>
          <Text style={s.error}>
            Não foi possível carregar os registros. Confira a conexão e a
            migração de dívidas.
          </Text>
          <Action
            label="Tentar novamente"
            run={() => {
              refresh();
              accounts.reload();
            }}
          />
        </View>
      </Screen>
    );
  if (!rows || accounts.loading)
    return (
      <Screen>
        <Text style={s.info}>Carregando registros…</Text>
      </Screen>
    );
  const filtered = rows.filter((row) => row.debt.receivable === incoming);
  const total = (direction: boolean) =>
    rows.reduce(
      (sum, r) => sum + (r.debt.receivable === direction ? r.remaining : 0),
      0,
    );
  return (
    <Screen>
      <View style={{ gap: 16 }}>
        <View style={s.card}>
          <Text style={s.info}>Saldos pendentes</Text>
          <View style={s.row}>
            {[false, true].map((direction) => (
              <Action
                key={String(direction)}
                label={
                  (direction ? 'A receber' : 'Eu devo') +
                  '\n' +
                  formatCents(total(direction))
                }
                primary={incoming === direction}
                run={() => {
                  change(direction);
                  setNotice('');
                }}
              />
            ))}
          </View>
          <Text style={s.info}>
            Use para acordos pessoais e empréstimos. Contas a pagar e reembolsos
            de cartão têm controles próprios.
          </Text>
        </View>
        {!!notice && <Text style={s.good}>{notice}</Text>}
        <Action
          primary
          label={incoming ? '+ Novo valor a receber' : '+ Nova dívida'}
          run={() => open({ kind: 'new', receivable: incoming })}
        />
        {!filtered.length && (
          <Text style={s.info}>
            {incoming
              ? 'Nenhum valor a receber cadastrado.'
              : 'Nenhuma dívida cadastrada.'}
          </Text>
        )}
        {filtered.map((row) => (
          <DebtCard
            key={row.debt.id}
            row={row}
            accounts={accounts.options}
            open={open}
          />
        ))}
        <Link style={s.link} href="/planejamento">
          Voltar ao planejamento
        </Link>
      </View>
    </Screen>
  );
}
