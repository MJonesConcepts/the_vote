import assert from 'node:assert/strict';
import fs from 'node:fs';

const server = fs.readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
const requiredTypes = [
  'IDENTITY_INTERACTIONS_LOCKED',
  'IDENTITY_INTERACTIONS_UNLOCKED',
  'ZKID_SIGN_IN_VERIFIED',
];

for (const type of requiredTypes) {
  assert.ok(server.includes(`'${type}'`), `blockchain-node allowedTypes is missing ${type}`);
}

console.log('Blockchain allowed type checks passed');
