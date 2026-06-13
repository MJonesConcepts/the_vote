export function shouldSkipLocalServerFetch(url: string) {
  if (process.env.NODE_ENV !== 'production') return false;
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

