export type FloorHistoryEntry = {
  id: string;
  viewedAt: number;
};

const MAX_ENTRIES = 200;
const HISTORY_PREFIX = 'floorHistory';

const getHistoryKey = (userId?: string | null) =>
  `${HISTORY_PREFIX}:${userId || 'guest'}`;

export function readFloorHistory(userId?: string | null): FloorHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getHistoryKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => ({
        id: String(entry?.id || ''),
        viewedAt: Number(entry?.viewedAt || 0),
      }))
      .filter((entry) => entry.id && Number.isFinite(entry.viewedAt))
      .sort((a, b) => b.viewedAt - a.viewedAt);
  } catch {
    return [];
  }
}

export function recordFloorView(videoId: string, userId?: string | null) {
  if (typeof window === 'undefined') return;
  const id = String(videoId || '');
  if (!id) return;
  const entries = readFloorHistory(userId);
  const next: FloorHistoryEntry[] = [
    { id, viewedAt: Date.now() },
    ...entries.filter((entry) => entry.id !== id),
  ].slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(getHistoryKey(userId), JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
