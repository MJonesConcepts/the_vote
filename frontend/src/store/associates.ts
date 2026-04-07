'use client';

import { create } from 'zustand';
import { users } from '@/lib/api';

type AssociatesState = {
  associateMap: Record<string, true>;
  lastLoadedForUserId: string | null;
  isLoading: boolean;
  loadForUser: (userId: string) => Promise<void>;
  clear: () => void;
};

export const useAssociatesStore = create<AssociatesState>((set, get) => ({
  associateMap: {},
  lastLoadedForUserId: null,
  isLoading: false,

  loadForUser: async (userId: string) => {
    const id = String(userId || '').trim();
    if (!id) return;
    if (get().isLoading) return;
    if (get().lastLoadedForUserId === id && Object.keys(get().associateMap).length > 0) return;

    set({ isLoading: true });
    try {
      const res = await users.getAssociates(id, 1, 200);
      const list = Array.isArray(res?.data) ? res.data : [];

      const next: Record<string, true> = {};
      for (const u of list) {
        const uid = String((u as any)?.id ?? (u as any)?._id ?? '').trim();
        if (uid) next[uid] = true;
      }

      set({ associateMap: next, lastLoadedForUserId: id });
    } catch {
      // Non-fatal. We'll treat unknown users as non-associates until next refresh.
      set({ associateMap: {}, lastLoadedForUserId: id });
    } finally {
      set({ isLoading: false });
    }
  },

  clear: () => set({ associateMap: {}, lastLoadedForUserId: null, isLoading: false }),
}));

