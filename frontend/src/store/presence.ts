'use client';

import { create } from 'zustand';
import { fetchAPI, type ApiResponse } from '@/lib/api';

type SyncState = 'unknown' | 'synced';

type PresenceState = {
  onlineMap: Record<string, true>;
  syncState: SyncState;

  syncOnlineUsers: () => Promise<void>;
  heartbeat: () => Promise<void>;
  reset: () => void;
};

export const usePresenceStore = create<PresenceState>((set, get) => ({
  onlineMap: {},
  syncState: 'unknown',

  heartbeat: async () => {
    // Best-effort. Any error should not affect app rendering.
    await fetchAPI<ApiResponse<{ ok: boolean }>>(`/presence/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  syncOnlineUsers: async () => {
    const res = await fetchAPI<ApiResponse<{ onlineUserIds: string[] }>>(`/presence/online-users`);
    const ids = Array.isArray(res?.data?.onlineUserIds) ? res.data.onlineUserIds : [];
    const next: Record<string, true> = {};
    for (const id of ids) {
      const s = String(id || '').trim();
      if (s) next[s] = true;
    }
    set({ onlineMap: next, syncState: 'synced' });
  },

  reset: () => set({ onlineMap: {}, syncState: 'unknown' }),
}));

