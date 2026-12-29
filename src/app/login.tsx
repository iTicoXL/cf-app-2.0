import { useState } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { Screen, theme } from '../components/Screen';
import { useAuth } from '../features/auth/Auth';
import { canPreview, supabase } from '../services/supabase';

export default function Login() {
  const { enterPreview } = useAuth();
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit() {
    if (!supabase || busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      return setMessage('Informe um e-mail válido.');
    if (!password || (signup && password.length < 8))
      return setMessage(
        signup ? 'Use pelo menos 8 caracteres.' : 'Informe sua senha.',
      );
    setBusy(true);
    setMessage('');
    try {
      const credentials = { email: email.trim(), password };
      const { data, error } = signup
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials);
      if (error) {
        if (error.status === 429)
          return setMessage('Muitas tentativas. Aguarde alguns minutos.');
        if (error.code === 'email_not_confirmed')
          return setMessage('Confirme seu e-mail antes de entrar.');
        return setMessage(
          signup
            ? 'Não foi possível cadastrar. Confira os dados e a força da senha.'
            : 'Não foi possível entrar. Confira o e-mail e a senha.',
        );
      }
      if (signup && !data.session) {
        setPassword('');
        setSignup(false);
        setMessage(
          'Confira seu e-mail para confirmar o cadastro. Depois, volte aqui para entrar.',
        );
      }
    } catch {
      setMessage(
        'Não foi possível conectar. Verifique sua conexão e tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.container}>
        <Text style={styles.brand}>CF / MEU FINANCEIRO</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {signup ? 'Criar conta' : 'Entrar'}
        </Text>
        {supabase ? (
          <>
            <Text style={styles.label}>E-mail</Text>
            <TextInput
              accessibilityLabel="E-mail"
              style={styles.input}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              autoCorrect={false}
              editable={!busy}
              value={email}
              onChangeText={setEmail}
            />
            <Text style={styles.label}>
              Senha{signup ? ' · mínimo de 8 caracteres' : ''}
            </Text>
            <TextInput
              accessibilityLabel="Senha"
              style={styles.input}
              autoComplete={signup ? 'new-password' : 'current-password'}
              secureTextEntry
              editable={!busy}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
            />
            {!!message && (
              <Text accessibilityRole="alert" style={styles.label}>
                {message}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              disabled={busy}
              onPress={submit}
            >
              <Text style={styles.actionText}>
                {busy ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setSignup(!signup);
                setMessage('');
                setPassword('');
              }}
            >
              <Text style={styles.link}>
                {signup ? 'Já tenho conta' : 'Criar uma conta'}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.label}>
              {canPreview
                ? 'O Supabase ainda não foi configurado. Explore o painel com dados fictícios, sem criar uma conta ou salvar informações.'
                : 'A configuração do Supabase está ausente ou inválida. Verifique a URL e a chave pública do projeto.'}
            </Text>
            {canPreview && (
              <Pressable
                accessibilityRole="button"
                style={styles.action}
                onPress={enterPreview}
              >
                <Text style={styles.actionText}>Abrir demonstração</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  container: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    paddingTop: 52,
    gap: 14,
  },
  brand: {
    color: theme.accent,
    fontWeight: 'bold',
    letterSpacing: 2,
    fontSize: 13,
  },
  title: { fontSize: 32, fontWeight: 'bold', color: 'white', marginBottom: 10 },
  label: { color: theme.muted, fontSize: 16, lineHeight: 24 },
  input: {
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#435A76',
    padding: 16,
    fontSize: 16,
    color: 'white',
  },
  action: {
    backgroundColor: theme.accent,
    padding: 16,
    borderRadius: 12,
    marginTop: 10,
  },
  actionText: {
    color: theme.background,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
  },
  link: { color: theme.accent, textAlign: 'center', padding: 14, fontSize: 16 },
});
