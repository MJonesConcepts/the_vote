import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import os from 'os';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { createServer as createHttpsServer } from 'https';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'chain.db');
const PORT = process.env.BLOCKCHAIN_PORT || 4444;
const HOST = process.env.HOST || '0.0.0.0';
const SSL_KEY_PATH = process.env.SSL_KEY_PATH?.trim();
const SSL_CERT_PATH = process.env.SSL_CERT_PATH?.trim();
const USE_HTTPS = Boolean(SSL_KEY_PATH && SSL_CERT_PATH);

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ─── Database setup ───────────────────────────────────────────────────────────

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS blocks (
    idx           INTEGER PRIMARY KEY,
    timestamp     TEXT    NOT NULL,
    type          TEXT    NOT NULL,
    data          TEXT    NOT NULL,
    previous_hash TEXT    NOT NULL,
    hash          TEXT    NOT NULL UNIQUE,
    merkle_root   TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_blocks_type      ON blocks(type);
  CREATE INDEX IF NOT EXISTS idx_blocks_timestamp ON blocks(timestamp);
`);

// Migration: add merkle_root column if it doesn't exist (existing deployments)
try {
  db.exec(`ALTER TABLE blocks ADD COLUMN merkle_root TEXT`);
  console.log('[Chain] Migration: added merkle_root column');
} catch {
  // Column already exists — that's fine
}

// ─── Merkle tree ──────────────────────────────────────────────────────────────

/**
 * Compute the merkle root of a data object.
 * Leaves are sorted key:value pairs so the root is deterministic.
 */
function computeMerkleRoot(data) {
  const entries = Object.entries(data).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return '0'.repeat(64);

  let nodes = entries.map(([k, v]) =>
    crypto.createHash('sha256').update(`${k}:${String(v)}`).digest('hex')
  );

  while (nodes.length > 1) {
    const next = [];
    for (let i = 0; i < nodes.length; i += 2) {
      const left = nodes[i];
      const right = i + 1 < nodes.length ? nodes[i + 1] : nodes[i]; // duplicate last if odd
      next.push(crypto.createHash('sha256').update(left + right).digest('hex'));
    }
    nodes = next;
  }

  return nodes[0];
}

/**
 * Compute a merkle proof for a specific key in a data object.
 * Returns the sibling hashes needed to reconstruct the root from the leaf.
 */
function computeMerkleProof(data, targetKey) {
  const entries = Object.entries(data).sort(([a], [b]) => a.localeCompare(b));
  const targetIdx = entries.findIndex(([k]) => k === targetKey);
  if (targetIdx === -1) return null;

  const leaves = entries.map(([k, v]) => ({
    key: k,
    value: String(v),
    hash: crypto.createHash('sha256').update(`${k}:${String(v)}`).digest('hex'),
  }));

  let nodes = leaves.map(l => l.hash);
  const proof = [];
  let idx = targetIdx;

  while (nodes.length > 1) {
    const next = [];
    for (let i = 0; i < nodes.length; i += 2) {
      const left = nodes[i];
      const right = i + 1 < nodes.length ? nodes[i + 1] : nodes[i];
      next.push(crypto.createHash('sha256').update(left + right).digest('hex'));
      if (i === idx || i + 1 === idx) {
        if (idx % 2 === 0) {
          proof.push({ position: 'right', hash: right });
        } else {
          proof.push({ position: 'left', hash: left });
        }
      }
    }
    idx = Math.floor(idx / 2);
    nodes = next;
  }

  return {
    leaf: leaves[targetIdx],
    proof,
    root: nodes[0],
  };
}

// ─── Chain logic ──────────────────────────────────────────────────────────────

function computeHash(index, timestamp, type, data, previousHash) {
  const payload = `${index}${timestamp}${type}${JSON.stringify(data)}${previousHash}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function getLastBlock() {
  return db.prepare('SELECT * FROM blocks ORDER BY idx DESC LIMIT 1').get();
}

function addBlock(type, data) {
  const last = getLastBlock();
  const index = last ? last.idx + 1 : 0;
  const previousHash = last ? last.hash : '0'.repeat(64);
  const timestamp = new Date().toISOString();
  const hash = computeHash(index, timestamp, type, data, previousHash);
  const merkleRoot = computeMerkleRoot(data);

  db.prepare(`
    INSERT INTO blocks (idx, timestamp, type, data, previous_hash, hash, merkle_root)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(index, timestamp, type, JSON.stringify(data), previousHash, hash, merkleRoot);

  return { index, timestamp, type, data, previousHash, hash, merkleRoot };
}

function verifyChain() {
  const blocks = db.prepare('SELECT * FROM blocks ORDER BY idx ASC').all();
  if (blocks.length === 0) return { valid: true, length: 0, tampered: null };

  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i];
    const prev = blocks[i - 1];

    if (block.previous_hash !== prev.hash) {
      return { valid: false, tampered: block.idx, reason: 'Previous hash mismatch' };
    }

    const expected = computeHash(
      block.idx, block.timestamp, block.type,
      JSON.parse(block.data), block.previous_hash
    );
    if (expected !== block.hash) {
      return { valid: false, tampered: block.idx, reason: 'Hash mismatch — block data altered' };
    }

    // Verify merkle root if present
    if (block.merkle_root) {
      const expectedRoot = computeMerkleRoot(JSON.parse(block.data));
      if (expectedRoot !== block.merkle_root) {
        return { valid: false, tampered: block.idx, reason: 'Merkle root mismatch — data altered' };
      }
    }
  }

  return { valid: true, length: blocks.length, tampered: null };
}

function parseBlock(row) {
  return {
    index: row.idx,
    timestamp: row.timestamp,
    type: row.type,
    data: JSON.parse(row.data),
    previousHash: row.previous_hash,
    hash: row.hash,
    merkleRoot: row.merkle_root ?? null,
  };
}

function parseHeader(row) {
  return {
    index: row.idx,
    timestamp: row.timestamp,
    type: row.type,
    previousHash: row.previous_hash,
    hash: row.hash,
    merkleRoot: row.merkle_root ?? null,
  };
}

// Backfill merkle roots for existing blocks that have none
const nullRoots = db.prepare('SELECT idx, data FROM blocks WHERE merkle_root IS NULL').all();
if (nullRoots.length > 0) {
  console.log(`[Chain] Backfilling merkle roots for ${nullRoots.length} existing blocks...`);
  const update = db.prepare('UPDATE blocks SET merkle_root = ? WHERE idx = ?');
  for (const row of nullRoots) {
    const root = computeMerkleRoot(JSON.parse(row.data));
    update.run(root, row.idx);
  }
  console.log('[Chain] Merkle root backfill complete');
}

// ─── Genesis block ────────────────────────────────────────────────────────────

if (!getLastBlock()) {
  addBlock('GENESIS', {
    message: 'Iswi — Transparent Ledger Genesis',
    version: '2.0.0',
    createdAt: new Date().toISOString(),
  });
  console.log('[Chain] Genesis block created');
}

// ─── Express API ──────────────────────────────────────────────────────────────

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const allowedTypes = [
  'GENESIS', 'POST_CREATED', 'DRAFT_CREATED', 'PRIMER_CREATED', 'PROPOSITION_CREATED',
  'COMMENT', 'YAY', 'NAY', 'VOTE',
  'IDENTITY_INTERACTIONS_LOCKED', 'IDENTITY_INTERACTIONS_UNLOCKED',
  'UZ_LOGON',
  'UZ_LOGOFF',
  'ACCOUNT_RESET_DELETED',
  'SNAPSHOT',
];

// ── Add a block ───────────────────────────────────────────────────────────────
app.post('/block', (req, res) => {
  const { type, data } = req.body;
  if (!type || !data) return res.status(400).json({ error: 'type and data required' });
  if (!allowedTypes.includes(type)) return res.status(400).json({ error: `Unknown block type: ${type}` });
  try {
    const block = addBlock(type, data);
    res.status(201).json(block);
  } catch (err) {
    console.error('[Chain] addBlock error:', err);
    res.status(500).json({ error: 'Failed to add block' });
  }
});

// ── Full chain (paginated) ────────────────────────────────────────────────────
app.get('/chain', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, parseInt(req.query.limit) || 50);
  const skip = (page - 1) * limit;
  const type = req.query.type || null;
  const search = req.query.search || null;

  let where = '';
  const params = [];
  if (type)   { where += ' AND type = ?';                                   params.push(type); }
  if (search) { where += ' AND (data LIKE ? OR type LIKE ? OR hash LIKE ?)'; const s = `%${search}%`; params.push(s, s, s); }

  const total = db.prepare(`SELECT COUNT(*) as n FROM blocks WHERE 1=1${where}`).get(...params).n;
  const rows  = db.prepare(`SELECT * FROM blocks WHERE 1=1${where} ORDER BY idx DESC LIMIT ? OFFSET ?`).all(...params, limit, skip);

  res.json({ data: rows.map(parseBlock), total, page, limit, totalPages: Math.ceil(total / limit) });
});

// ── Headers only (for light clients) ─────────────────────────────────────────
// Returns block headers without the full data payload.
// Light clients download and store these to verify the chain independently.
app.get('/headers', (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(500, parseInt(req.query.limit) || 100);
  const skip  = (page - 1) * limit;
  const since = parseInt(req.query.since) || 0; // fetch headers after this block index

  const total = db.prepare('SELECT COUNT(*) as n FROM blocks WHERE idx >= ?').get(since).n;
  const rows  = db.prepare('SELECT idx, timestamp, type, previous_hash, hash, merkle_root FROM blocks WHERE idx >= ? ORDER BY idx ASC LIMIT ? OFFSET ?').all(since, limit, skip);

  res.json({
    data: rows.map(parseHeader),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    chainTip: rows.length > 0 ? rows[rows.length - 1].idx : since,
  });
});

// ── Merkle proof for a specific block ────────────────────────────────────────
// Returns the full data + merkle proof for each field so a client can verify
// any specific field value against the stored merkle root without trusting us.
app.get('/proof/:index', (req, res) => {
  const row = db.prepare('SELECT * FROM blocks WHERE idx = ?').get(parseInt(req.params.index));
  if (!row) return res.status(404).json({ error: 'Block not found' });

  const data = JSON.parse(row.data);
  const proofs = {};
  for (const key of Object.keys(data)) {
    proofs[key] = computeMerkleProof(data, key);
  }

  res.json({
    index: row.idx,
    hash: row.hash,
    merkleRoot: row.merkle_root,
    data,
    proofs,
  });
});

// ── Record lookup by userId or propositionId ──────────────────────────────────
// Returns all blocks where the data contains a specific userId or propositionId,
// each with its merkle proof so clients can verify independently.
app.get('/record', (req, res) => {
  const { userId, propositionId, type } = req.query;
  if (!userId && !propositionId) return res.status(400).json({ error: 'userId or propositionId required' });

  let where = '1=1';
  const params = [];
  if (userId)        { where += ' AND data LIKE ?'; params.push(`%"${userId}"%`); }
  if (propositionId) { where += ' AND data LIKE ?'; params.push(`%"${propositionId}"%`); }
  if (type)          { where += ' AND type = ?';    params.push(type); }

  const rows = db.prepare(`SELECT * FROM blocks WHERE ${where} ORDER BY idx ASC`).all(...params);

  const results = rows.map(row => {
    const data = JSON.parse(row.data);
    const proofKey = userId ? 'userId' : 'propositionId';
    return {
      index: row.idx,
      timestamp: row.timestamp,
      type: row.type,
      hash: row.hash,
      previousHash: row.previous_hash,
      merkleRoot: row.merkle_root,
      data,
      proof: computeMerkleProof(data, proofKey),
    };
  });

  res.json({ data: results, total: results.length });
});

// ── Single block ──────────────────────────────────────────────────────────────
app.get('/block/:index', (req, res) => {
  const row = db.prepare('SELECT * FROM blocks WHERE idx = ?').get(parseInt(req.params.index));
  if (!row) return res.status(404).json({ error: 'Block not found' });
  res.json(parseBlock(row));
});

// ── Latest N blocks ───────────────────────────────────────────────────────────
app.get('/latest', (req, res) => {
  const n = Math.min(100, parseInt(req.query.n) || 20);
  const rows = db.prepare('SELECT * FROM blocks ORDER BY idx DESC LIMIT ?').all(n);
  res.json(rows.map(parseBlock));
});

// ── Chain integrity verification ──────────────────────────────────────────────
app.get('/verify', (_req, res) => res.json(verifyChain()));

// ── Stats ─────────────────────────────────────────────────────────────────────
app.get('/stats', (_req, res) => {
  const total  = db.prepare('SELECT COUNT(*) as n FROM blocks').get().n;
  const byType = db.prepare('SELECT type, COUNT(*) as count FROM blocks GROUP BY type ORDER BY count DESC').all();
  const last   = getLastBlock();
  res.json({ totalBlocks: total, latestBlock: last ? parseBlock(last) : null, byType });
});

const server = USE_HTTPS
  ? createHttpsServer(
      {
        key: fs.readFileSync(SSL_KEY_PATH, 'utf8'),
        cert: fs.readFileSync(SSL_CERT_PATH, 'utf8'),
      },
      app
    )
  : app;

server.listen(PORT, HOST, () => {
  console.log(`\n🔗 Iswi Blockchain Node v2`);
  console.log(`   Scheme  : ${USE_HTTPS ? 'https' : 'http'}`);
  console.log(`   Port    : ${PORT}`);
  console.log(`   DB      : ${DB_PATH}`);
  console.log(`   Chain   : ${db.prepare('SELECT COUNT(*) as n FROM blocks').get().n} blocks`);
  console.log(`   Merkle  : enabled\n`);

  // Register this server node and keep it alive
  const API_URL = process.env.API_URL || 'http://localhost:3001/api/v1';
  const NODE_ID = 'datacenter-iswi-vps';
  const heartbeat = () => fetch(`${API_URL}/nodes/heartbeat`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nodeId: NODE_ID, computeType: 'datacenter', version: '2.0.0', region: 'South Africa' }),
  }).catch(() => {});
  heartbeat();
  setInterval(heartbeat, 5 * 60 * 1000);
});
