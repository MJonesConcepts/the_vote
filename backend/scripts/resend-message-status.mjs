import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '..', '.env');
const messageId = process.argv[2];

if (!messageId) {
  console.error('Usage: node scripts/resend-message-status.mjs <resend-message-id>');
  process.exit(1);
}

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  if (!line || line.trimStart().startsWith('#')) continue;
  const splitAt = line.indexOf('=');
  if (splitAt === -1) continue;
  env[line.slice(0, splitAt)] = line.slice(splitAt + 1);
}

if (!env.RESEND_API_KEY) {
  console.error('RESEND_API_KEY is not set in backend/.env');
  process.exit(1);
}

const response = await fetch(`https://api.resend.com/emails/${encodeURIComponent(messageId)}`, {
  headers: {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
  },
});

console.log(JSON.stringify({
  status: response.status,
  body: await response.json().catch(async () => await response.text()),
}, null, 2));
