import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'chain.db');
const PORT = process.env.BLOCKCHAIN_PORT || 4444;

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ─── Database setup ───────────────────────────────────────────────────────────

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS blocks (
    idx         INTEGER PRIMARY KEY,
    timestamp   TEXT    NOT NULL,
    type        TEXT    NOT NULL,
    data        TEXT    NOT NULL,
    previous_hash TEXT  NOT NULL,
    hash        TEXT    NOT NULL UNIQUE
  );

  CREATE INDEX IF NOT EXISTS idx_blocks_type      ON blocks(type);
  CREATE INDEX IF NOT EXISTS idx_blocks_timestamp ON blocks(timestamp);
`);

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

  db.prepare(`
    INSERT INTO blocks (idx, timestamp, type, data, previous_hash, hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(index, timestamp, type, JSON.stringify(data), previousHash, hash);

  return { index, timestamp, type, data, previousHash, hash };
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
      block.idx,
      block.timestamp,
      block.type,
      JSON.parse(block.data),
      block.previous_hash
    );
    if (expected !== block.hash) {
      return { valid: false, tampered: block.idx, reason: 'Hash mismatch — block data altered' };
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
  };
}

// ─── Genesis block ────────────────────────────────────────────────────────────

if (!getLastBlock()) {
  addBlock('GENESIS', {
    message: 'Iswi — Transparent Ledger Genesis',
    version: '1.0.0',
    createdAt: new Date().toISOString(),
  });
  console.log('[Chain] Genesis block created');
}

// ─── Express API ──────────────────────────────────────────────────────────────

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Add a block
app.post('/block', (req, res) => {
  const { type, data } = req.body;
  if (!type || !data) return res.status(400).json({ error: 'type and data required' });

  const allowedTypes = [
    'GENESIS', 'POST_CREATED', 'DRAFT_CREATED', 'PRIMER_CREATED', 'PROPOSITION_CREATED',
    'COMMENT', 'YAY', 'NAY', 'VOTE', 'SNAPSHOT',
  ];
  if (!allowedTypes.includes(type)) {
    return res.status(400).json({ error: `Unknown block type: ${type}` });
  }

  try {
    const block = addBlock(type, data);
    res.status(201).json(block);
  } catch (err) {
    console.error('[Chain] addBlock error:', err);
    res.status(500).json({ error: 'Failed to add block' });
  }
});

// Get full chain (paginated)
app.get('/chain', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, parseInt(req.query.limit) || 50);
  const skip = (page - 1) * limit;
  const type = req.query.type || null;
  const search = req.query.search || null;

  let where = '';
  const params = [];

  if (type) {
    where += ' AND type = ?';
    params.push(type);
  }
  if (search) {
    where += ' AND (data LIKE ? OR type LIKE ? OR hash LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s);
  }

  const total = db.prepare(`SELECT COUNT(*) as n FROM blocks WHERE 1=1${where}`).get(...params).n;
  const rows = db.prepare(
    `SELECT * FROM blocks WHERE 1=1${where} ORDER BY idx DESC LIMIT ? OFFSET ?`
  ).all(...params, limit, skip);

  res.json({
    data: rows.map(parseBlock),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  });
});

// Get single block
app.get('/block/:index', (req, res) => {
  const row = db.prepare('SELECT * FROM blocks WHERE idx = ?').get(parseInt(req.params.index));
  if (!row) return res.status(404).json({ error: 'Block not found' });
  res.json(parseBlock(row));
});

// Latest N blocks (for real-time feed)
app.get('/latest', (req, res) => {
  const n = Math.min(100, parseInt(req.query.n) || 20);
  const rows = db.prepare('SELECT * FROM blocks ORDER BY idx DESC LIMIT ?').all(n);
  res.json(rows.map(parseBlock));
});

// Verify chain integrity
app.get('/verify', (_req, res) => {
  res.json(verifyChain());
});

// Chain stats
app.get('/stats', (_req, res) => {
  const total = db.prepare('SELECT COUNT(*) as n FROM blocks').get().n;
  const byType = db.prepare(
    'SELECT type, COUNT(*) as count FROM blocks GROUP BY type ORDER BY count DESC'
  ).all();
  const last = getLastBlock();
  res.json({
    totalBlocks: total,
    latestBlock: last ? parseBlock(last) : null,
    byType,
  });
});

app.listen(PORT, () => {
  console.log(`\n🔗 Iswi Blockchain Node`);
  console.log(`   Port    : ${PORT}`);
  console.log(`   DB      : ${DB_PATH}`);
  console.log(`   Chain   : ${db.prepare('SELECT COUNT(*) as n FROM blocks').get().n} blocks\n`);
});
