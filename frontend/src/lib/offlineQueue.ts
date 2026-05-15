import { get, set, del } from 'idb-keyval';
import { getToken } from './api';

export interface QueuedAction {
  id:        string;
  label:     string;        // human-readable, e.g. "Vote on proposition"
  endpoint:  string;        // e.g. "/propositions/abc/vote"
  method:    string;        // POST | DELETE | PATCH
  body?:     string;        // JSON.stringify'd body
  token?:    string;        // auth token at queue time
  createdAt: number;
}

const QUEUE_KEY = 'iswi-offline-queue';

export async function enqueue(
  action: Omit<QueuedAction, 'id' | 'createdAt' | 'token'>
): Promise<void> {
  const queue = await getQueue();
  const item: QueuedAction = {
    ...action,
    id:        `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    token:     getToken() ?? undefined,
    createdAt: Date.now(),
  };
  await set(QUEUE_KEY, [...queue, item]);
}

export async function getQueue(): Promise<QueuedAction[]> {
  return (await get<QueuedAction[]>(QUEUE_KEY)) ?? [];
}

export async function removeFromQueue(id: string): Promise<void> {
  const queue = await getQueue();
  await set(QUEUE_KEY, queue.filter(a => a.id !== id));
}

export async function clearQueue(): Promise<void> {
  await del(QUEUE_KEY);
}

export async function flushQueue(
  apiUrl: string,
  onSuccess?: (label: string) => void,
  onFailure?: (label: string) => void
): Promise<void> {
  const queue = await getQueue();
  if (queue.length === 0) return;

  for (const action of queue) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (action.token) headers['Authorization'] = `Bearer ${action.token}`;

      const res = await fetch(`${apiUrl}${action.endpoint}`, {
        method:  action.method,
        headers,
        body:    action.body,
      });

      if (res.ok || res.status === 409) {
        // 409 Conflict = already applied (idempotent) — treat as success
        await removeFromQueue(action.id);
        onSuccess?.(action.label);
      } else {
        onFailure?.(action.label);
      }
    } catch {
      // Still offline — leave in queue, stop flushing
      break;
    }
  }
}
