const LEGACY_API_CACHES = ["iswi-api-cache"];

export async function clearLegacyApiCache() {
  if (typeof window === "undefined" || !("caches" in window)) return;

  await Promise.all(
    LEGACY_API_CACHES.map((cacheName) =>
      window.caches.delete(cacheName).catch(() => false)
    )
  );
}

export async function updateActiveServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

  const registration = await navigator.serviceWorker.ready.catch(() => null);
  await registration?.update().catch(() => undefined);
}
