import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../../components/Screen';
import { parseCents } from '../../utils/money';
import { ruleError, toggle, type Rule } from './budget';
import type { Category } from '../categories/names';

export function RuleEditor({
  initial,
  others,
  categories,
  save,
  cancel,
}: {
  initial?: Rule;
  others: Rule[];
  categories: Category[];
  save: (rule: Rule) => void;
  cancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [mode, setMode] = useState<Rule['mode']>(initial?.mode ?? 'fixed');
  const [value, setValue] = useState(
    initial
      ? String(initial.value).padStart(3, '0').replace(/(..)$/, ',$1')
      : '',
  );
  const [ids, setIds] = useState(initial?.categories ?? []);
  const [error, setError] = useState('');
  function apply() {
    const rule = {
      name: name.trim(),
      mode,
      value: parseCents(value) ?? 0,
      categories: ids,
    };
    const issue = ruleError(rule, others);
    if (issue) return setError(issue);
    save(rule);
  }
  return (
    <View style={s.gap}>
      <Text style={s.title}>{initial ? 'Editar destino' : 'Novo destino'}</Text>
      <Text style={s.text}>Nome do destino</Text>
      <TextInput
        style={s.input}
        accessibilityLabel="Nome do destino"
        placeholder="Ex. Reserva"
        placeholderTextColor={theme.muted}
        value={name}
        onChangeText={setName}
        maxLength={80}
      />
      <View style={s.row}>
        {(['fixed', 'percent'] as const).map((choice) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: choice === mode }}
            key={choice}
            style={[s.chip, choice === mode && s.selected]}
            onPress={() => {
              if (mode !== choice) {
                setMode(choice);
                setValue('');
                setError('');
              }
            }}
          >
            <Text style={s.text}>
              {choice === 'fixed' ? 'Fixo (R$)' : 'Percentual (%)'}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.text}>
        {mode === 'fixed'
          ? 'Valor fixo (R$)'
          : 'Percentual da renda selecionada (%)'}
      </Text>
      <TextInput
        accessibilityLabel={mode === 'fixed' ? 'Valor fixo' : 'Percentual'}
        style={s.input}
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        placeholder={mode === 'fixed' ? '800,00' : '25'}
        placeholderTextColor={theme.muted}
      />
      <Text style={s.text}>Categorias de despesa (opcional)</Text>
      <Text style={s.info}>
        Vincule categorias para acompanhar os gastos. Cada categoria pode
        pertencer a um único destino.
      </Text>
      <View style={s.row}>
        {categories.map((c) => {
          const owner = others.find((r) => r.categories.includes(c.id));
          const checked = ids.includes(c.id);
          return (
            <Pressable
              key={c.id}
              accessibilityRole="checkbox"
              disabled={!!owner}
              accessibilityState={{ checked, disabled: !!owner }}
              onPress={() => setIds(toggle(ids, c.id))}
              style={[s.chip, checked && s.selected]}
            >
              <Text style={owner ? s.info : s.text}>
                {checked ? '✓ ' : ''}
                {c.name}
                {owner ? ' · ' + owner.name : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#FFADA9' }}>
          {error}
        </Text>
      )}
      <Pressable accessibilityRole="button" style={s.primary} onPress={apply}>
        <Text style={s.action}>Aplicar ao orçamento</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.chip} onPress={cancel}>
        <Text style={s.text}>Cancelar</Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  gap: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  title: { color: 'white', fontSize: 22, fontWeight: 'bold' },
  text: { color: 'white', fontSize: 16 },
  info: { color: theme.muted, lineHeight: 21 },
  chip: {
    minHeight: 46,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#405674',
  },
  selected: { backgroundColor: '#264B76', borderColor: theme.accent },
  input: {
    color: 'white',
    backgroundColor: theme.card,
    borderRadius: 12,
    fontSize: 17,
    padding: 15,
  },
  primary: { padding: 16, borderRadius: 12, backgroundColor: theme.accent },
  action: { color: theme.background, fontWeight: 'bold', textAlign: 'center' },
});
