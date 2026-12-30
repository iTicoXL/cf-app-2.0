import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../components/Screen';
import { formatCents } from '../../utils/money';
import { displayDate } from '../bills/dates';
import type { CardLimit } from './useCardLimits';
import { projectedLimit } from './limits';

function Amount({ title, value }: { title: string; value: number }) {
  return (
    <View style={s.row}>
      <Text style={s.info}>{title}</Text>
      <Text style={s.value}>{formatCents(value)}</Text>
    </View>
  );
}

export function LimitSummary({ card }: { card: CardLimit }) {
  const pct = (100 * card.used_cents) / card.limit_cents;
  const over = card.available_cents < 0;
  const color = over ? '#FFADA9' : pct >= 90 ? '#FFD086' : '#72DEBC';
  return (
    <View style={s.block}>
      <Text style={s.info}>
        {over ? 'Limite excedido em' : 'Limite disponível'}
      </Text>
      <Text style={{ color, fontSize: 24, fontWeight: 'bold' }}>
        {formatCents(Math.abs(card.available_cents))}
      </Text>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Limite utilizado"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.min(100, Math.round(pct)),
          text:
            pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
            '% utilizado',
        }}
        style={s.track}
      >
        <View
          style={{
            height: 8,
            width: `${Math.min(100, pct)}%`,
            backgroundColor: color,
          }}
        />
      </View>
      <Amount
        title={
          'Utilizado (' +
          pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
          '%)'
        }
        value={card.used_cents}
      />
      <Amount title="Limite total" value={card.limit_cents} />
      <View style={s.line} />
      {card.closed_cents > 0 && (
        <Amount title="Faturas fechadas em aberto" value={card.closed_cents} />
      )}
      <Amount
        title={'Fatura atual · fecha ' + displayDate(card.current_close)}
        value={card.current_cents}
      />
      <Amount
        title={'Próxima · fecha ' + displayDate(card.next_close)}
        value={card.next_cents}
      />
      {card.used_cents >
        card.closed_cents + card.current_cents + card.next_cents && (
        <Amount
          title="Demais faturas"
          value={
            card.used_cents -
            card.closed_cents -
            card.current_cents -
            card.next_cents
          }
        />
      )}
    </View>
  );
}

export function LimitPreview({
  card,
  amount,
  previous = 0,
}: {
  card: CardLimit;
  amount: number | null;
  previous?: number;
}) {
  const after = projectedLimit(card.available_cents, amount, previous);
  return (
    <View style={s.block}>
      <Amount title="Disponível agora" value={card.available_cents} />
      {after !== null && <Amount title="Após salvar" value={after} />}
      {after !== null && after < 0 && (
        <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
          O limite ficará excedido em {formatCents(-after)}. Você ainda pode
          salvar a compra.
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  block: { gap: 9 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  info: { color: theme.muted, fontSize: 15 },
  value: { color: 'white', fontWeight: '600', fontSize: 15 },
  track: {
    height: 8,
    overflow: 'hidden',
    borderRadius: 5,
    backgroundColor: '#384E6D',
  },
  line: { height: 1, backgroundColor: '#384E6D', marginVertical: 4 },
});
