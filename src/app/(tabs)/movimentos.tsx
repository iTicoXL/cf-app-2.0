import { Screen } from '../../components/Screen';
import { TransactionList } from '../../features/transactions/TransactionList';

export default function Movimentos() {
  return (
    <Screen title="Movimentos · Exemplo">
      <TransactionList />
    </Screen>
  );
}
