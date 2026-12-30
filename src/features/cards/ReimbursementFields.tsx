import { Pressable, View, Text, TextInput, StyleSheet } from 'react-native';
import { theme } from '../../components/Screen';
import { formatCents, parseCents } from '../../utils/money';

export function ReimbursementFields({
  value,
  change,
  total,
  disabled,
}: {
  value: string | null;
  change: (value: string | null) => void;
  total: number | null;
  disabled: boolean;
}) {
  const enabled = value !== null;
  const amount = enabled ? parseCents(value) : null;
  return (
    <View style={s.box}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: enabled }}
        disabled={disabled}
        onPress={() =>
          change(
            enabled
              ? null
              : total && total > 0
                ? String(total).padStart(3, '0').replace(/(..)$/, ',$1')
                : '',
          )
        }
      >
        <Text style={s.button}>
          {enabled ? '☑' : '☐'} Compra com reembolso de terceiro
        </Text>
      </Pressable>
      {enabled && (
        <>
          <Text style={s.text}>
            Informe o responsável e quanto ele deve devolver pela compra
            inteira, somando todas as parcelas.
          </Text>
          <Text style={s.label}>Valor a receber (R$)</Text>
          <TextInput
            accessibilityLabel="Valor a receber"
            style={s.input}
            editable={!disabled}
            keyboardType="decimal-pad"
            selectTextOnFocus
            value={value}
            onChangeText={change}
            placeholder="0,00"
            placeholderTextColor={theme.muted}
          />
          {total !== null &&
            amount !== null &&
            amount > 0 &&
            amount <= total && (
              <Text style={s.text}>
                Sua parte · {formatCents(total - amount)}
              </Text>
            )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  box: { gap: 8 },
  button: { color: theme.accent, fontWeight: 'bold', paddingVertical: 13 },
  label: { color: 'white', fontWeight: '600' },
  text: { color: theme.muted, lineHeight: 21 },
  input: {
    color: 'white',
    padding: 14,
    fontSize: 16,
    backgroundColor: theme.card,
    borderRadius: 12,
  },
});
