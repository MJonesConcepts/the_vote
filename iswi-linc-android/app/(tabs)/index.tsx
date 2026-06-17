import { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Linking, RefreshControl,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS, EXPLORER_URL, API_URL } from '../../src/constants';
import { getCount, getTip, getMyRecords, type ChainHeader } from '../../src/chain-store';
import { syncNow, isSyncing, getLastError, getLastResult } from '../../src/sync-manager';
import { useAuth } from '../../src/auth-context';
import { clearSession } from '../../src/auth-store';
import { stopForegroundSync } from '../../src/foreground-service';
import type { VerifyResult as VR } from '../../src/verifier';

interface DashState {
  count: number;
  tip: ChainHeader | null;
  recordCount: number;
  nodesOnline: number | null;
  syncing: boolean;
  syncError: string | null;
  verifyResult: VR | null;
}

export default function DashboardScreen() {
  const { user, setUser } = useAuth();
  const [state, setState] = useState<DashState>({
    count: 0, tip: null, recordCount: 0, nodesOnline: null,
    syncing: false, syncError: null, verifyResult: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [howOpen, setHowOpen]       = useState(false);

  async function refresh() {
    const [count, tip, records, nodeRes] = await Promise.all([
      getCount(),
      getTip(),
      getMyRecords(),
      fetch(`${API_URL}/nodes/count`).then(r => r.json()).catch(() => null),
    ]);
    setState({
      count,
      tip,
      recordCount:  records.length,
      nodesOnline:  nodeRes?.data?.online ?? null,
      syncing:      isSyncing(),
      syncError:    getLastError(),
      verifyResult: getLastResult(),
    });
  }

  useFocusEffect(useCallback(() => {
    refresh();
    const interval = setInterval(refresh, 30_000);
    return () => clearInterval(interval);
  }, []));

  async function handleSync() {
    setRefreshing(true);
    await syncNow();
    await refresh();
    setRefreshing(false);
  }

  async function handleLogout() {
    await stopForegroundSync();
    await clearSession();
    setUser(null);
    router.replace('/login');
  }

  function bannerVariant(): 'valid' | 'invalid' | 'error' | 'unknown' {
    if (state.verifyResult?.valid === true)  return 'valid';
    if (state.verifyResult?.valid === false) return 'invalid';
    if (state.syncError)                     return 'error';
    return 'unknown';
  }

  function bannerText(): string {
    const vr = state.verifyResult;
    if (vr?.valid === true)  return `✓ Chain verified — ${state.count} headers, all intact`;
    if (vr?.valid === false) return `✗ TAMPER DETECTED at block #${vr.tampered}: ${vr.reason}`;
    if (state.syncError)     return `⚠ Sync failed: ${state.syncError}`;
    return state.syncing ? '⏳ Syncing…' : '⏳ Waiting for first sync…';
  }

  const variant = bannerVariant();

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleSync} tintColor={COLORS.primary} />
      }
    >
      <View style={s.header}>
        <Text style={s.title}>Dashboard</Text>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={s.logoutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.subtitle}>
        Your device is an independent verification node for the Iswi civic blockchain.
      </Text>
      {user && (
        <Text style={s.userText}>Signed in as {user.displayName ?? user.username}</Text>
      )}

      <View style={[s.banner, s[`banner_${variant}`]]}>
        <Text style={[s.bannerText, s[`bannerText_${variant}`]]}>{bannerText()}</Text>
      </View>

      <View style={s.statsGrid}>
        <StatCard label="Headers stored" value={state.count.toLocaleString()} />
        <StatCard label="Chain tip"      value={state.tip ? `#${state.tip.idx}` : '—'} />
        <StatCard label="My records"     value={String(state.recordCount)} />
        <StatCard
          label="Nodes healthy"
          value={state.nodesOnline !== null ? String(state.nodesOnline) : '—'}
          onPress={() => Linking.openURL(`${EXPLORER_URL}/nodes`)}
          accent
        />
      </View>

      <TouchableOpacity style={s.card} onPress={() => setHowOpen(v => !v)} activeOpacity={0.8}>
        <View style={s.cardTitleRow}>
          <Text style={s.cardTitle}>How this works</Text>
          <Text style={s.cardChevron}>{howOpen ? '▲' : '▼'}</Text>
        </View>
        {howOpen && (
          <Text style={s.cardBody}>
            This app stores the Iswi blockchain's block headers on your device. Every 6 minutes it
            fetches new headers and independently verifies the hash chain — without trusting the Iswi
            server. Your votes and actions are cryptographically anchored to the chain and cannot be
            silently changed.
          </Text>
        )}
      </TouchableOpacity>

      <View style={s.btnRow}>
        <TouchableOpacity style={s.ghostBtn} onPress={handleSync}>
          <Text style={s.ghostBtnText}>↻ Sync now</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.ghostBtn} onPress={() => Linking.openURL(EXPLORER_URL)}>
          <Text style={s.ghostBtnText}>🔗 Explorer</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function StatCard({ label, value, onPress, accent }: {
  label: string; value: string; onPress?: () => void; accent?: boolean;
}) {
  const card = (
    <View style={[s.statCard, accent && s.statCardAccent]}>
      <View style={s.statCardRow}>
        <Text style={s.statLabel}>{label}</Text>
        <View style={s.statCardRight}>
          <Text style={[s.statValue, accent && s.statValueAccent]}>{value}</Text>
          {accent && <Text style={s.statCardHint}>view all →</Text>}
        </View>
      </View>
    </View>
  );
  return onPress
    ? <TouchableOpacity onPress={onPress} activeOpacity={0.7}>{card}</TouchableOpacity>
    : card;
}

const s = StyleSheet.create({
  scroll:    { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingTop: 56 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  title:     { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  logoutText: { color: COLORS.muted, fontSize: 13 },
  subtitle:  { color: COLORS.muted, fontSize: 13, marginBottom: 2 },
  userText:  { color: COLORS.muted, fontSize: 12, marginBottom: 16 },

  banner: {
    borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1,
  },
  // eslint-disable-next-line @typescript-eslint/naming-convention
  banner_valid:   { backgroundColor: '#0a1e0f', borderColor: '#1e4a28' },
  banner_invalid: { backgroundColor: '#1e0a0a', borderColor: '#4a1e1e' },
  banner_error:   { backgroundColor: '#1e150a', borderColor: '#4a3a1e' },
  banner_unknown: { backgroundColor: COLORS.surface2, borderColor: COLORS.border },
  bannerText: { fontSize: 13, fontWeight: '600' },
  bannerText_valid:   { color: '#5dba7e' },
  bannerText_invalid: { color: '#e87878' },
  bannerText_error:   { color: '#e8a878' },
  bannerText_unknown: { color: COLORS.muted },

  statsGrid: { flexDirection: 'column', gap: 10, marginBottom: 16 },
  statCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
  },
  statCardRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statCardRight: { alignItems: 'flex-end' },
  statLabel: {
    color: COLORS.muted, fontSize: 11,
    textTransform: 'uppercase', letterSpacing: 0.5,
  },
  statValue:       { color: COLORS.primary, fontSize: 22, fontWeight: '700' },
  statCardAccent:  { borderColor: '#1e4a28' },
  statValueAccent: { color: COLORS.accent },
  statCardHint:    { color: COLORS.accent, fontSize: 10, marginTop: 1 },

  card: {
    backgroundColor: COLORS.surface, borderColor: COLORS.border,
    borderWidth: 1, borderRadius: 10, padding: 18, marginBottom: 16,
  },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle:    { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  cardChevron:  { color: COLORS.muted, fontSize: 12 },
  cardBody:     { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginTop: 10 },

  btnRow:     { flexDirection: 'row', gap: 10 },
  ghostBtn:   { borderColor: COLORS.border, borderWidth: 1, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  ghostBtnText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
} as const);
