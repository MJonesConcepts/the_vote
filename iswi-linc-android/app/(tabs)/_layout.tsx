import { useEffect } from 'react';
import { Text } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useAuth } from '../../src/auth-context';
import { COLORS } from '../../src/constants';

export default function TabsLayout() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) router.replace('/login');
  }, [user]);

  if (!user) return null;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
        },
        tabBarActiveTintColor:   COLORS.primary,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 18, color }}>🏠</Text>,
        }}
      />
      <Tabs.Screen
        name="records"
        options={{
          title: 'My Records',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 18, color }}>🗳️</Text>,
        }}
      />
      <Tabs.Screen
        name="verify"
        options={{
          title: 'Verify',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 18, color }}>🔐</Text>,
        }}
      />
    </Tabs>
  );
}
