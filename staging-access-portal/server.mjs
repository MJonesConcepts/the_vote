import crypto from 'crypto';
import fs from 'fs/promises';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function loadEnvFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote)) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

await loadEnvFile(path.join(__dirname, '.env'));

const config = {
  host: process.env.PORTAL_HOST || '127.0.0.1',
  port: Number(process.env.PORTAL_PORT || 3210),
  title: process.env.PORTAL_TITLE || 'Iswi Staging Access',
  passwordHash: process.env.PORTAL_PASSWORD_HASH || '',
  sessionSecret: process.env.PORTAL_SESSION_SECRET || '',
  codexPublicKey: process.env.CODEX_PUBLIC_KEY || '',
  authorizedKeysPath:
    process.env.TARGET_AUTHORIZED_KEYS ||
    '/home/iswi-staging-agent/.ssh/authorized_keys',
  statePath:
    process.env.PORTAL_STATE_PATH ||
    path.join(__dirname, 'state', 'access.json'),
  ttlMinutes: Number(process.env.ACCESS_TTL_MINUTES || 240),
};

const markerStart = '# ISWI_STAGING_PORTAL_BEGIN';
const markerEnd = '# ISWI_STAGING_PORTAL_END';
const sessions = new Map();

function requireConfig() {
  const missing = [];
  if (!config.passwordHash) missing.push('PORTAL_PASSWORD_HASH');
  if (!config.sessionSecret) missing.push('PORTAL_SESSION_SECRET');
  if (!config.codexPublicKey) missing.push('CODEX_PUBLIC_KEY');
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
}

function parseCookies(req) {
  const cookies = {};
  const header = req.headers.cookie || '';
  for (const pair of header.split(';')) {
    const [rawName, ...rawValue] = pair.trim().split('=');
    if (!rawName) continue;
    cookies[rawName] = decodeURIComponent(rawValue.join('='));
  }
  return cookies;
}

function sign(value) {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(value)
    .digest('base64url');
}

function createSession() {
  const id = crypto.randomBytes(32).toString('base64url');
  sessions.set(id, { createdAt: Date.now() });
  return `${id}.${sign(id)}`;
}

function getSession(req) {
  const token = parseCookies(req).iswi_staging_portal;
  if (!token) return null;
  const [id, signature] = token.split('.');
  if (!id || !signature || signature !== sign(id)) return null;
  return sessions.has(id) ? id : null;
}

function timingSafeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function verifyPassword(password) {
  const [iterationsRaw, salt, expected] = config.passwordHash.split(':');
  const iterations = Number(iterationsRaw);
  if (!iterations || !salt || !expected) return false;
  const derived = crypto
    .pbkdf2Sync(password, salt, iterations, 32, 'sha256')
    .toString('base64url');
  return timingSafeEqual(derived, expected);
}

function html(body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${config.title}</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0b0f0d; color: #f8fafc; }
    main { width: min(720px, calc(100vw - 32px)); margin: 48px auto; }
    section { border: 1px solid #334155; background: #111827; border-radius: 8px; padding: 24px; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    p { color: #cbd5e1; line-height: 1.5; }
    input, button { font: inherit; border-radius: 6px; padding: 12px 14px; }
    input { width: 100%; box-sizing: border-box; border: 1px solid #475569; background: #020617; color: #f8fafc; }
    button { border: 0; cursor: pointer; font-weight: 700; }
    form { display: grid; gap: 12px; margin-top: 18px; }
    .row { display: flex; gap: 12px; flex-wrap: wrap; }
    .primary { background: #34d399; color: #022c22; }
    .danger { background: #fb7185; color: #450a0a; }
    .muted { background: #334155; color: #f8fafc; }
    code { display: block; overflow-wrap: anywhere; background: #020617; padding: 12px; border-radius: 6px; color: #a7f3d0; }
    .status { margin: 16px 0; padding: 14px; border-radius: 6px; background: #020617; }
  </style>
</head>
<body><main>${body}</main></body>
</html>`;
}

async function readText(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

async function writeState(state) {
  await fs.mkdir(path.dirname(config.statePath), { recursive: true });
  await fs.writeFile(config.statePath, JSON.stringify(state, null, 2));
}

async function readState() {
  const raw = await readText(config.statePath);
  if (!raw) return { open: false, expiresAt: null };
  try {
    return JSON.parse(raw);
  } catch {
    return { open: false, expiresAt: null };
  }
}

function stripPortalBlock(content) {
  const lines = content.split(/\r?\n/);
  const output = [];
  let skipping = false;
  for (const line of lines) {
    if (line.startsWith(markerStart)) {
      skipping = true;
      continue;
    }
    if (line.startsWith(markerEnd)) {
      skipping = false;
      continue;
    }
    if (!skipping) output.push(line);
  }
  return output.join('\n').trimEnd() + '\n';
}

async function closeAccess() {
  const current = await readText(config.authorizedKeysPath);
  await fs.mkdir(path.dirname(config.authorizedKeysPath), { recursive: true });
  await fs.writeFile(config.authorizedKeysPath, stripPortalBlock(current), {
    mode: 0o600,
  });
  await writeState({ open: false, expiresAt: null, closedAt: new Date().toISOString() });
}

async function openAccess() {
  const expiresAt = new Date(Date.now() + config.ttlMinutes * 60 * 1000).toISOString();
  const current = stripPortalBlock(await readText(config.authorizedKeysPath));
  const block = [
    `${markerStart} ${expiresAt}`,
    config.codexPublicKey.trim(),
    markerEnd,
    '',
  ].join('\n');
  await fs.mkdir(path.dirname(config.authorizedKeysPath), { recursive: true });
  await fs.writeFile(config.authorizedKeysPath, current + block, { mode: 0o600 });
  await writeState({ open: true, expiresAt, openedAt: new Date().toISOString() });
}

async function getAccessStatus() {
  const state = await readState();
  if (state.open && state.expiresAt && Date.parse(state.expiresAt) <= Date.now()) {
    await closeAccess();
    return { open: false, expiresAt: null };
  }
  const keys = await readText(config.authorizedKeysPath);
  return {
    open: keys.includes(markerStart),
    expiresAt: state.expiresAt || null,
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
  res.end(body);
}

async function readForm(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

async function renderPortal(res) {
  const status = await getAccessStatus();
  const body = html(`<section>
    <h1>${config.title}</h1>
    <p>Temporary Codex SSH access to the staging development workspace.</p>
    <div class="status">
      <strong>Status:</strong> ${status.open ? 'Open' : 'Closed'}<br>
      <strong>Expires:</strong> ${status.expiresAt || 'Not active'}<br>
      <strong>Authorized keys:</strong>
      <code>${config.authorizedKeysPath}</code>
    </div>
    <div class="row">
      <form method="post" action="/open">
        <button class="primary" type="submit">Open Codex Access</button>
      </form>
      <form method="post" action="/close">
        <button class="danger" type="submit">Close Access</button>
      </form>
      <form method="post" action="/logout">
        <button class="muted" type="submit">Sign Out</button>
      </form>
    </div>
  </section>`);
  send(res, 200, body);
}

async function handle(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const session = getSession(req);

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (!session) {
    if (req.method === 'POST' && url.pathname === '/login') {
      const form = await readForm(req);
      if (verifyPassword(String(form.get('password') || ''))) {
        send(res, 303, '', {
          Location: '/',
          'Set-Cookie': `iswi_staging_portal=${createSession()}; HttpOnly; Secure; SameSite=Strict; Path=/`,
        });
        return;
      }
      send(res, 401, html('<section><h1>Sign in failed</h1><p>Invalid password.</p><a href="/">Try again</a></section>'));
      return;
    }
    send(res, 200, html(`<section>
      <h1>${config.title}</h1>
      <p>Sign in to open or close temporary staging access.</p>
      <form method="post" action="/login">
        <input type="password" name="password" autocomplete="current-password" required autofocus>
        <button class="primary" type="submit">Sign In</button>
      </form>
    </section>`));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/open') {
    await openAccess();
    send(res, 303, '', { Location: '/' });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/close') {
    await closeAccess();
    send(res, 303, '', { Location: '/' });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/logout') {
    send(res, 303, '', {
      Location: '/',
      'Set-Cookie': 'iswi_staging_portal=; Max-Age=0; HttpOnly; Secure; SameSite=Strict; Path=/',
    });
    return;
  }

  await renderPortal(res);
}

requireConfig();

setInterval(() => {
  getAccessStatus().catch((error) => console.error('[portal] cleanup failed', error));
}, 60 * 1000).unref();

http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('[portal] request failed', error);
    send(res, 500, html('<section><h1>Portal error</h1><p>Check server logs.</p></section>'));
  });
}).listen(config.port, config.host, () => {
  console.log(`${config.title} listening on ${config.host}:${config.port}`);
});
