/* eslint-disable @typescript-eslint/no-explicit-any */
import { Store } from "@tauri-apps/plugin-store";

const STORE_PATH = "thevote.store.json";
// Note: this is a persistence layer. Encryption is handled separately
// via Stronghold (wired in Tauri) and can be layered here when needed.

const isDesktop =
  typeof window !== "undefined" &&
  (window as any).__TAURI_INTERNALS__ !== undefined;

let storePromise: Promise<Store> | null = null;

async function getStore(): Promise<Store | null> {
  if (!isDesktop) return null;
  if (!storePromise) {
    storePromise = (async () => {
      const store = await Store.load(STORE_PATH);
      return store;
    })();
  }
  return storePromise;
}

export async function desktopCacheGet<T>(key: string): Promise<T | null> {
  const store = await getStore();
  if (!store) return null;
  return (await store.get<T>(key)) ?? null;
}

export async function desktopCacheSet<T>(key: string, value: T): Promise<void> {
  const store = await getStore();
  if (!store) return;
  await store.set(key, value as any);
  await store.save();
}

export async function desktopCacheDelete(key: string): Promise<void> {
  const store = await getStore();
  if (!store) return;
  await store.delete(key);
  await store.save();
}
