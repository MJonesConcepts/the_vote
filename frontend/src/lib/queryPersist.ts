import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { get, set, del } from 'idb-keyval';

const IDB_KEY = 'iswi-query-cache';

// IndexedDB-backed async persister — survives page closes and app restarts
export const idbPersister = createAsyncStoragePersister({
  storage: {
    getItem:    (key: string) => get<string>(key),
    setItem:    (key: string, value: string) => set(key, value),
    removeItem: (key: string) => del(key),
  },
  key:          IDB_KEY,
  throttleTime: 1000, // debounce writes — avoid thrashing on rapid updates
});

// 24 hours — how long persisted cache is considered valid
export const CACHE_MAX_AGE = 24 * 60 * 60 * 1000;
