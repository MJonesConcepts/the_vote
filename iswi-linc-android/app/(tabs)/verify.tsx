import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { COLORS } from '../../src/constants';
import { getAllHeaders } from '../../src/chain-store';
import { verifyChain, type VerifyResult } from '../../src/verifier';

export default function VerifyScreen() {
  const [running, setRunning] = useState(false);
  const [result, setResult]   = useState<VerifyResult | null>(null);

  async function handleVerify() {
    setRunning(true);
    setResult(null);
    try {
      const headers = await getAllHeaders();
      setResult(verifyChain(headers));
    } finally {
      setRunning(false);
    }
  }

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.container}>
      <Text style={s.title}>Verify Chain</Text>
      <Text style={s.subtitle}>Run a full local hash chain verification — no server involved.</Text>

      <View style={s.card}>
        <Text style={s.cardTitle}>Local verification</Text>
        <Text style={s.cardBody}>
          This checks every header stored on your device: each block's{' '}
          <Text style={s.code}>previousHash</Text> must equal the prior block's{' '}
          <Text style={s.code}>hash</Text>. Computed entirely on your device — no server trust needed.
        </Text>

        <TouchableOpacity
          style={[s.btn, running && s.btnDisabled]}
          onPress={handleVerify}
          disabled={running}
          activeOpacity={0.8}
        >
          {running
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={s.btnText}>Run verification</Text>
          }
        </TouchableOpacity>

        {result && (
          <View style={[s.result, result.valid ? s.resultValid : s.resultInvalid]}>
            {result.valid ? (
              <Text style={s.resultValidText}>
                ✓ Chain is VALID — {result.length} headers verified on your device. No tampering detected.
              </Text>
            ) : (
              <Text style={s.resultInvalidText}>
                ✗ TAMPERING DETECTED at block #{result.tampered}{'\n'}
                <Text style={s.resultInvalidSmall}>{result.reason}</Text>
              </Text>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll:    { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingTop: 56 },
  title:     { color: COLORS.text, fontSize: 22, fontWeight: '700', marginBottom: 4 },
  subtitle:  { color: COLORS.muted, fontSize: 13, marginBottom: 20 },

  card: {
    backgroundColor: COLORS.surface, borderColor: COLORS.border,
    borderWidth: 1, borderRadius: 10, padding: 18,
  },
  cardTitle:  { color: COLORS.text, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  cardBody:   { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  code:       { fontFamily: 'monospace', color: COLORS.text, fontSize: 13 },

  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: 8, paddingVertical: 11, paddingHorizontal: 20,
    alignItems: 'center', justifyContent: 'center',
    alignSelf: 'flex-start', minHeight: 44, minWidth: 160,
  },
  btnDisabled: { opacity: 0.5 },
  btnText:     { color: '#fff', fontSize: 14, fontWeight: '600' },

  result:        { marginTop: 16, borderRadius: 8, padding: 14, borderWidth: 1 },
  resultValid:   { backgroundColor: '#0a1e0f', borderColor: '#1e4a28' },
  resultInvalid: { backgroundColor: '#1e0a0a', borderColor: '#4a1e1e' },

  resultValidText:   { color: '#5dba7e', fontSize: 13, fontWeight: '600' },
  resultInvalidText: { color: '#e87878', fontSize: 13, fontWeight: '600' },
  resultInvalidSmall: { fontSize: 12, fontWeight: '400' },
});
