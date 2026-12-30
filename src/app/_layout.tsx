import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { theme } from '../components/Screen';
import { ActivityIndicator } from 'react-native';
import { AuthProvider, useAuth } from '../features/auth/Auth';

export default function Layout() {
  return (
    <AuthProvider>
      <Routes />
    </AuthProvider>
  );
}

function Routes() {
  const { ready, signedIn } = useAuth();
  if (!ready)
    return (
      <ActivityIndicator
        style={{ flex: 1, backgroundColor: theme.background }}
        color={theme.accent}
      />
    );
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: 'white',
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="dividas"
            options={{ title: 'Dívidas e valores a receber' }}
          />
          <Stack.Screen name="atalhos" options={{ title: 'Acesso rápido' }} />
          <Stack.Screen
            name="objetivos"
            options={{ title: 'Objetivos financeiros' }}
          />
          <Stack.Screen
            name="movimentacao"
            options={{ title: 'Movimentação' }}
          />
          <Stack.Screen name="faturas" options={{ title: 'Faturas' }} />
          <Stack.Screen name="reembolsos" options={{ title: 'Reembolsos' }} />
          <Stack.Screen name="categorias" options={{ title: 'Categorias' }} />
          <Stack.Screen
            name="contas"
            options={{ title: 'Minhas contas a pagar' }}
          />
          <Stack.Screen
            name="contas-bancarias"
            options={{ title: 'Contas bancárias' }}
          />
        </Stack.Protected>
      </Stack>
    </>
  );
}
