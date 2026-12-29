import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { theme } from '../../components/Screen';

const tabs = [
  ['index', 'Início', '⌂'],
  ['movimentos', 'Movimentos', '⇄'],
  ['cartoes', 'Cartões', '▣'],
  ['planejamento', 'Planejamento', '◎'],
];

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: '#2C405C' },
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontSize: 11 },
      }}
    >
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color }) => (
              <Text style={{ color, fontSize: 23 }}>{icon}</Text>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
