import { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, RefreshControl, Linking,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS, EXPLORER_URL } from '../../src/constants';
import { getMyRecords, type MyRecord } from '../../src/chain-store';
import { syncNow } from '../../src/sync-manager';

export default function RecordsScreen() {
  const [records, setRecords]   = useState<MyRecord[]>([]);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [refreshing, setRefreshing] = useState(false);

  async function loadRecords() {
    const recs = await getMyRecords();
    setRecords(recs);
    setLoading(false);
  }

  useFocusEffect(useCallback(() => {
    setLoading(true);
    loadRecords();
  }, []));

  async function handleRefresh() {
    setRefreshing(true);
    await syncNow();
    await loadRecords();
    setRefreshing(false);
  }

  function toggleExpand(idx: number) {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  }

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} />
      }
    >
      <Text style={s.title}>My Records</Text>
      <Text style={s.subtitle}>
        Every action you have taken that is anchored to the blockchain, with cryptographic proof.
      </Text>

      {loading ? (
        <Text style={s.empty}>Loading…</Text>
      ) : records.length === 0 ? (
        <Text style={s.empty}>No on-chain records yet.</Text>
      ) : (
        records.map(r => (
          <RecordCard
            key={r.idx}
            record={r}
            expanded={expanded.has(r.idx)}
            onToggle={() => toggleExpand(r.idx)}
          />
        ))
      )}
    </ScrollView>
  );
}

function RecordCard({
  record: r,
  expanded,
  onToggle,
}: {
  record: MyRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  const isVote = r.type === 'VOTE';

  return (
    <View style={s.record}>
      <TouchableOpacity style={s.recordHeader} onPress={onToggle} activeOpacity={0.7}>
        <View style={[s.badge, isVote ? s.badgeVote : s.badgePost]}>
          <Text style={[s.badgeText, isVote ? s.badgeVoteText : s.badgePostText]}>
            {r.type}
          </Text>
        </View>
        <Text style={s.hash} numberOfLines={1}>{r.hash.slice(0, 20)}…</Text>
        <Text style={s.time}>{new Date(r.timestamp).toLocaleDateString()}</Text>
        {r.merkle_root
          ? <View style={[s.badge, s.badgeValid]}><Text style={s.badgeValidText}>✓ Valid</Text></View>
          : <View style={s.badge}><Text style={s.badgeText}>—</Text></View>
        }
      </TouchableOpacity>

      {expanded && (
        <View style={s.body}>
          <Text style={s.bodyLine}>
            Block #{r.idx} · {new Date(r.timestamp).toLocaleString()}
          </Text>

          <Text style={s.fieldLabel}>Hash</Text>
          <Text style={s.mono}>{r.hash}</Text>

          {r.merkle_root && (
            <>
              <Text style={s.fieldLabel}>Merkle Root</Text>
              <Text style={s.mono}>{r.merkle_root}</Text>
            </>
          )}

          <Text style={s.fieldLabel}>Data</Text>
          <Text style={s.mono}>{JSON.stringify(r.data, null, 2)}</Text>

          <TouchableOpacity onPress={() => Linking.openURL(`${EXPLORER_URL}/proof/${r.idx}`)}>
            <Text style={s.explorerLink}>View full merkle proof in explorer →</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  scroll:    { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingTop: 56 },
  title:     { color: COLORS.text, fontSize: 22, fontWeight: '700', marginBottom: 4 },
  subtitle:  { color: COLORS.muted, fontSize: 13, marginBottom: 20 },
  empty:     { color: COLORS.muted, fontSize: 14, textAlign: 'center', marginTop: 40 },

  record: {
    borderColor: COLORS.border, borderWidth: 1,
    borderRadius: 10, marginBottom: 10, overflow: 'hidden',
  },
  recordHeader: {
    flexDirection: 'row', alignItems: 'center',
    gap: 8, padding: 12,
    backgroundColor: COLORS.surface,
  },

  badge: {
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 20, backgroundColor: COLORS.surface2,
  },
  badgeText: {
    fontSize: 10, fontWeight: '700',
    color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  badgeVote:     { backgroundColor: '#0f2616' },
  badgeVoteText: { fontSize: 10, fontWeight: '700', color: '#5dba7e', textTransform: 'uppercase', letterSpacing: 0.5 },
  badgePost:     { backgroundColor: '#0f1c2e' },
  badgePostText: { fontSize: 10, fontWeight: '700', color: '#5d9eba', textTransform: 'uppercase', letterSpacing: 0.5 },
  badgeValid:    { backgroundColor: '#0f2616' },
  badgeValidText: { fontSize: 10, fontWeight: '700', color: '#5dba7e', letterSpacing: 0.5 },

  hash: { flex: 1, fontFamily: 'monospace', fontSize: 11, color: COLORS.muted },
  time: { fontSize: 11, color: COLORS.muted, flexShrink: 0 },

  body: {
    padding: 14,
    backgroundColor: COLORS.surface2,
    borderTopColor: COLORS.border, borderTopWidth: 1,
    gap: 4,
  },
  bodyLine:    { color: COLORS.muted, fontSize: 12 },
  fieldLabel:  { color: COLORS.text, fontSize: 12, fontWeight: '600', marginTop: 8 },
  mono:        { fontFamily: 'monospace', fontSize: 11, color: COLORS.muted },
  explorerLink: { color: COLORS.accent, fontSize: 12, marginTop: 12 },
});
