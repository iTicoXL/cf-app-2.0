import { useState } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { Screen, theme } from '../components/Screen';
import {
  type Category,
  type CategoryKind,
  categoryLabels,
  cleanName,
  duplicateMessage,
  validateName,
} from '../features/categories/names';
import { useOptions } from '../features/transactions/useOptions';
import { supabase } from '../services/supabase';

type Action =
  { kind: 'create' } | { kind: 'rename' | 'remove'; item: Category };

export default function Categories() {
  const {
    options: categories,
    legacy,
    loading,
    failed,
    reload,
  } = useOptions('categories');
  const [action, setAction] = useState<Action>({ kind: 'create' });
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('ambas');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  function change(next: Action) {
    setAction(next);
    setName(next.kind === 'rename' ? next.item.name : '');
    setKind(next.kind === 'rename' ? (next.item.kind ?? 'ambas') : 'ambas');
    setError('');
    setNotice('');
  }

  async function submit() {
    if (!supabase || busy || loading || failed) return;
    const value = cleanName(name);
    if (action.kind !== 'remove') {
      const message = validateName(
        value,
        categories,
        action.kind === 'rename' ? action.item.id : undefined,
      );
      if (message) return setError(message);
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const table = supabase.from('categories');
      const fields: Omit<Category, 'id'> = legacy
        ? { name: value }
        : { name: value, kind };
      const request =
        action.kind === 'create'
          ? table.insert(fields)
          : action.kind === 'rename'
            ? table.update(fields).eq('id', action.item.id)
            : table.delete().eq('id', action.item.id);
      const { error } = await request.select('id').single();
      if (error?.code === '23505') return setError(duplicateMessage);
      if (error?.code === '23514')
        return setError(
          'O tipo escolhido é incompatível com movimentações existentes. Use Ambas ou mantenha o tipo anterior.',
        );
      if (error?.code === '23503')
        return setError(
          'Esta categoria está em uso. Altere a categoria das movimentações vinculadas antes de excluí-la.',
        );
      if (error) throw error;
      change({ kind: 'create' });
      setNotice(
        action.kind === 'create'
          ? 'Categoria cadastrada.'
          : action.kind === 'rename'
            ? 'Categoria atualizada.'
            : 'Categoria excluída.',
      );
      reload();
    } catch {
      setError(
        'Não foi possível confirmar a alteração. Confira a conexão e a lista antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (!supabase)
    return (
      <Screen>
        <Text style={s.muted}>
          Entre no app para gerenciar suas categorias.
        </Text>
      </Screen>
    );
  if (loading)
    return (
      <Screen>
        <Text style={s.muted}>Carregando categorias…</Text>
      </Screen>
    );
  if (failed)
    return (
      <Screen>
        <Text style={s.muted}>Não foi possível carregar as categorias.</Text>
        <Pressable accessibilityRole="button" onPress={reload}>
          <Text style={s.link}>Tentar novamente</Text>
        </Pressable>
      </Screen>
    );

  const removing = action.kind === 'remove';
  return (
    <Screen>
      <View style={s.card}>
        <Text accessibilityRole="header" style={s.title}>
          {removing
            ? 'Excluir categoria?'
            : action.kind === 'rename'
              ? 'Editar categoria'
              : 'Nova categoria'}
        </Text>
        {action.kind === 'remove' ? (
          <Text style={s.muted}>
            A categoria “{action.item.name}” será excluída da sua lista. Esta
            ação não pode ser desfeita.
          </Text>
        ) : (
          <>
            <Text style={s.muted}>
              {action.kind === 'rename'
                ? 'O novo nome também aparecerá nas movimentações vinculadas.'
                : 'Organize suas receitas e despesas por categoria.'}
            </Text>
            <TextInput
              accessibilityLabel="Nome da categoria"
              placeholder="Ex.: Alimentação"
              placeholderTextColor="#96A9C5"
              style={s.input}
              value={name}
              editable={!busy}
              maxLength={100}
              onChangeText={(text) => {
                setName(text);
                setError('');
                setNotice('');
              }}
              onSubmitEditing={submit}
              returnKeyType="done"
            />
            {legacy ? (
              <Text style={s.muted}>
                A seleção de tipo requer a migração de categorias no Supabase.
              </Text>
            ) : (
              <>
                <Text style={s.muted}>Tipo de categoria</Text>
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Tipo de categoria"
                  style={s.types}
                >
                  {(Object.keys(categoryLabels) as CategoryKind[]).map(
                    (option) => (
                      <Pressable
                        key={option}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: kind === option }}
                        disabled={busy}
                        style={[s.type, kind === option && s.active]}
                        onPress={() => {
                          setKind(option);
                          setError('');
                          setNotice('');
                        }}
                      >
                        <Text style={kind === option ? s.button : s.muted}>
                          {categoryLabels[option]}
                        </Text>
                      </Pressable>
                    ),
                  )}
                </View>
              </>
            )}
          </>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.success}>
            {notice}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          style={[s.primary, removing && s.danger]}
          disabled={busy}
          onPress={submit}
        >
          <Text style={s.button}>
            {busy
              ? 'Aguarde…'
              : removing
                ? 'Confirmar exclusão'
                : action.kind === 'rename'
                  ? 'Salvar alterações'
                  : 'Adicionar categoria'}
          </Text>
        </Pressable>
        {action.kind !== 'create' && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => change({ kind: 'create' })}
          >
            <Text style={s.link}>Cancelar</Text>
          </Pressable>
        )}
      </View>
      {action.kind === 'create' && (
        <>
          <Text style={s.title}>Minhas categorias ({categories.length})</Text>
          {!categories.length && (
            <Text style={s.muted}>Cadastre sua primeira categoria acima.</Text>
          )}
          {categories.map((item) => (
            <View key={item.id} style={s.row}>
              <View style={{ flexShrink: 1 }}>
                <Text style={s.name}>{item.name}</Text>
                {item.kind && (
                  <Text style={s.muted}>{categoryLabels[item.kind]}</Text>
                )}
              </View>
              <View style={s.controls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Editar ' + item.name}
                  disabled={busy}
                  onPress={() => change({ kind: 'rename', item })}
                >
                  <Text style={s.link}>Editar</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Excluir ' + item.name}
                  disabled={busy}
                  onPress={() => change({ kind: 'remove', item })}
                >
                  <Text style={[s.link, s.error]}>Excluir</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  types: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  type: {
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 10,
    borderRadius: 12,
    flexGrow: 1,
  },
  active: { backgroundColor: theme.accent },
  card: {
    padding: 18,
    backgroundColor: theme.card,
    borderRadius: 18,
    gap: 12,
    marginBottom: 24,
  },
  title: { fontSize: 20, fontWeight: 'bold', color: 'white' },
  muted: { fontSize: 15, color: theme.muted, lineHeight: 22 },
  input: {
    backgroundColor: theme.background,
    color: 'white',
    borderColor: '#435A76',
    borderWidth: 1,
    padding: 14,
    borderRadius: 12,
    fontSize: 16,
  },
  primary: { backgroundColor: theme.accent, padding: 15, borderRadius: 12 },
  button: {
    fontWeight: 'bold',
    color: theme.background,
    textAlign: 'center',
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#2C405C',
    paddingVertical: 8,
  },
  name: {
    color: 'white',
    fontSize: 16,
    paddingVertical: 8,
    marginRight: 10,
    flexShrink: 1,
  },
  controls: { flexDirection: 'row', gap: 20 },
  link: {
    color: theme.accent,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 15,
  },
  success: { color: '#72DEBC' },
  error: { color: '#FFADA9' },
  danger: { backgroundColor: '#FFADA9' },
});
