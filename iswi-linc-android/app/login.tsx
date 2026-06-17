import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Image, KeyboardAvoidingView, Platform, ActivityIndicator,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { API_URL, COLORS } from '../src/constants';
import { saveSession } from '../src/auth-store';
import { syncNow } from '../src/sync-manager';
import { registerBackgroundSync } from '../src/sync-task';
import { useAuth } from '../src/auth-context';

export default function LoginScreen() {
  const { setUser } = useAuth();
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword]               = useState('');
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState('');

  async function handleLogin() {
    if (!emailOrUsername.trim() || !password) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ emailOrUsername: emailOrUsername.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Login failed');
      await saveSession(json.data);
      setUser(json.data.user);
      syncNow();
      registerBackgroundSync();
      router.replace('/(tabs)');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={s.inner} keyboardShouldPersistTaps="handled">
        <View style={s.box}>
          <Image source={require('../assets/icon.png')} style={s.logo} />
          <Text style={s.title}>Sign in to Iswi-linc</Text>
          <Text style={s.sub}>Your Iswi account syncs the blockchain to this device.</Text>

          <Text style={s.label}>Email or username</Text>
          <TextInput
            style={s.input}
            value={emailOrUsername}
            onChangeText={setEmailOrUsername}
            placeholder="you@example.com"
            placeholderTextColor={COLORS.muted}
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
          />

          <Text style={s.label}>Password</Text>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={COLORS.muted}
            secureTextEntry
          />

          {error ? <Text style={s.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[s.btn, loading && s.btnDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={s.btnText}>Sign in</Text>
            }
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  inner: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  box: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 28,
    width: '100%',
    maxWidth: 400,
  },
  logo: { width: 48, height: 48, borderRadius: 12, marginBottom: 20 },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '700', marginBottom: 4 },
  sub: { color: COLORS.muted, fontSize: 13, lineHeight: 18, marginBottom: 24 },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '500', marginBottom: 4 },
  input: {
    backgroundColor: COLORS.surface2,
    color: COLORS.text,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  error: { color: COLORS.danger, fontSize: 13, marginBottom: 10 },
  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
