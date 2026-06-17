import * as chainStore from './chain-store';
import { verifyChain } from './verifier';
import type { VerifyResult } from './verifier';
import { loadSession } from './auth-store';
import { CHAIN_URL, API_URL } from './constants';
import * as SecureStore from 'expo-secure-store';
import * as Application from 'expo-application';

const NODE_ID_KEY = 'iswi_node_id';

async function getOrCreateNodeId(): Promise<string> {
  let id = await SecureStore.getItemAsync(NODE_ID_KEY);
  if (!id) {
    id = `android-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    await SecureStore.setItemAsync(NODE_ID_KEY, id);
  }
  return id;
}

let _syncing    = false;
let _lastError: string | null = null;
let _lastResult: VerifyResult | null = null;

export function isSyncing()     { return _syncing; }
export function getLastError()  { return _lastError; }
export function getLastResult() { return _lastResult; }

export async function syncNow(): Promise<void> {
  if (_syncing) return;
  _syncing = true;
  try {
    await _syncHeaders();
    const session = await loadSession();
    if (session?.user?.id) await _syncMyRecords(session.user.id);
    await _sendHeartbeat();
    _lastError = null;
  } catch (err: unknown) {
    _lastError = err instanceof Error ? err.message : 'Sync failed';
  } finally {
    _syncing = false;
  }
}

async function _syncHeaders(): Promise<void> {
  const tip   = await chainStore.getTip();
  const since = tip ? tip.idx + 1 : 0;
  let   page  = 1;

  while (true) {
    const res = await fetch(`${CHAIN_URL}/headers?since=${since}&page=${page}&limit=500`);
    if (!res.ok) break;
    const json = await res.json();
    const batch: Parameters<typeof chainStore.insertHeaders>[0] = json.data ?? [];
    if (batch.length === 0) break;

    await chainStore.insertHeaders(batch);
    const all = await chainStore.getAllHeaders();
    _lastResult = verifyChain(all);

    if (page >= json.totalPages) break;
    page++;
  }
}

async function _syncMyRecords(userId: string): Promise<void> {
  const res = await fetch(`${CHAIN_URL}/record?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) return;
  const json = await res.json();
  if (json.data?.length) await chainStore.upsertMyRecords(json.data);
}

async function _sendHeartbeat(): Promise<void> {
  try {
    const nodeId  = await getOrCreateNodeId();
    const version = Application.nativeApplicationVersion ?? '1.0.0';
    const tz      = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await fetch(`${API_URL}/nodes/heartbeat`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId, computeType: 'mobile', version, timezone: tz }),
    });
  } catch { /* silent */ }
}
