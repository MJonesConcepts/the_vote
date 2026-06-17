const DEFAULT_CHAIN_API_URL = process.env.CHAIN_API_URL || 'http://127.0.0.1:4455';

type RouteContext = {
  params: Promise<{ path?: string[] }>;
};

async function proxy(request: Request, context: RouteContext) {
  const { path = [] } = await context.params;
  const upstream = new URL(path.join('/'), DEFAULT_CHAIN_API_URL.replace(/\/+$/, '') + '/');
  const incoming = new URL(request.url);
  upstream.search = incoming.search;

  const response = await fetch(upstream, {
    method: request.method,
    headers: {
      accept: request.headers.get('accept') || 'application/json',
      'content-type': request.headers.get('content-type') || 'application/json',
    },
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
    cache: 'no-store',
  });

  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    },
  });
}

export const GET = proxy;
export const POST = proxy;
