const LEGACY_API_CACHES = ["iswi-api-cache"];
const NATIVE_DELIVERY_CACHE_VERSION = "2026-06-26-landscape-capture-v3";
const NATIVE_DELIVERY_CACHE_KEY = "iswi_native_delivery_cache_version";

function isNativeIswiApp() {
  return typeof window !== "undefined" && Boolean((window as any).__iswiNative);
}

export async function clearLegacyApiCache() {
  if (typeof window === "undefined" || !("caches" in window)) return;

  await Promise.all(
    LEGACY_API_CACHES.map((cacheName) =>
      window.caches.delete(cacheName).catch(() => false)
    )
  );
}

export async function clearNativeDeliveryCaches() {
  if (!isNativeIswiApp()) return;

  const previousVersion = window.localStorage.getItem(NATIVE_DELIVERY_CACHE_KEY);
  if (previousVersion === NATIVE_DELIVERY_CACHE_VERSION) return;

  const registrations =
    "serviceWorker" in navigator
      ? await navigator.serviceWorker.getRegistrations().catch(() => [])
      : [];
  const hadController = Boolean("serviceWorker" in navigator && navigator.serviceWorker.controller);

  if ("caches" in window) {
    const cacheNames = await window.caches.keys().catch(() => []);
    await Promise.all(cacheNames.map((cacheName) => window.caches.delete(cacheName).catch(() => false)));
  }

  await Promise.all(registrations.map((registration) => registration.unregister().catch(() => false)));
  window.localStorage.setItem(NATIVE_DELIVERY_CACHE_KEY, NATIVE_DELIVERY_CACHE_VERSION);

  if (hadController || registrations.length > 0) {
    window.location.reload();
  }
}

export async function updateActiveServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

  const registration = await navigator.serviceWorker.ready.catch(() => null);
  await registration?.update().catch(() => undefined);
}
