import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { theme } from './Screen';
export function Action({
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

export function Field({
  label,
  value,
  change,
  kind,
  placeholder,
}: {
  label: string;
  value: string;
  placeholder?: string;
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
            ? (placeholder ?? 'Ex. Viagem')
            : kind === 'money'
              ? '0,00'
              : 'DD/MM/AAAA'
        }
      />
    </View>
  );
}

export const decimal = (v?: number) =>
  v === undefined ? '' : String(v).padStart(3, '0').replace(/(..)$/, ',$1');

export const s = StyleSheet.create({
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
