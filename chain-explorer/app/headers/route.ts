const CHAIN_API_URL = (
  process.env.CHAIN_API_URL ||
  process.env.NEXT_PUBLIC_CHAIN_URL ||
  'https://api.iswi.co.za/blockchain'
).replace(/\/+$/, '');

export async function GET(request: Request) {
  const incoming = new URL(request.url);
  const upstream = new URL(`${CHAIN_API_URL}/headers`);
  upstream.search = incoming.search;

  const response = await fetch(upstream, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });

  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', '*');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
