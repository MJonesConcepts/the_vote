import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '..', '.env');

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

const listResponse = await fetch('https://api.resend.com/domains', {
  headers: {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
  },
});

const listBody = await listResponse.json().catch(async () => await listResponse.text());
const domainDetails = [];

if (listResponse.ok && Array.isArray(listBody?.data)) {
  for (const domain of listBody.data) {
    const detailResponse = await fetch(`https://api.resend.com/domains/${encodeURIComponent(domain.id)}`, {
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
      },
    });
    domainDetails.push({
      id: domain.id,
      name: domain.name,
      status: detailResponse.status,
      body: await detailResponse.json().catch(async () => await detailResponse.text()),
    });
  }
}

console.log(JSON.stringify({ status: listResponse.status, body: listBody, domainDetails }, null, 2));
