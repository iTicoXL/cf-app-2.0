import type { ReactNode } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const theme = {
  background: '#101B2D',
  card: '#1B2C45',
  accent: '#80AEFF',
  muted: '#B4C4DC',
};

export function Screen({
  children,
  title,
}: {
  children: ReactNode;
  title?: string;
}) {
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 36,
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
        }}
      >
        {title && (
          <Text
            accessibilityRole="header"
            style={{
              color: 'white',
              fontSize: 26,
              fontWeight: 'bold',
              marginBottom: 20,
            }}
          >
            {title}
          </Text>
        )}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Preview({
  title,
  children,
}: {
  title: string;
  children: string;
}) {
  return (
    <Screen title={title}>
      <Text
        style={{
          color: theme.muted,
          backgroundColor: theme.card,
          borderRadius: 16,
          padding: 20,
          lineHeight: 24,
        }}
      >
        {children}
      </Text>
    </Screen>
  );
}
