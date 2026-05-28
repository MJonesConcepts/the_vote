const LEGACY_API_CACHES = ["iswi-api-cache"];

export async function clearLegacyApiCache() {
  if (typeof window === "undefined" || !("caches" in window)) return;

  await Promise.all(
    LEGACY_API_CACHES.map((cacheName) =>
      window.caches.delete(cacheName).catch(() => false)
    )
  );
}
