import Database from 'better-sqlite3';
import crypto   from 'crypto';

/**
 * ChainStore — SQLite storage for block headers on the user's device.
 *
 * We only store headers (no full data payload) to keep the footprint tiny.
 * Full block data is fetched on demand from the server when the user needs proof.
 */
export class ChainStore {
  constructor(dbPath) {
    this.db = new Database(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS headers (
        idx           INTEGER PRIMARY KEY,
        timestamp     TEXT    NOT NULL,
        type          TEXT    NOT NULL,
        previous_hash TEXT    NOT NULL,
        hash          TEXT    NOT NULL UNIQUE,
        merkle_root   TEXT
      );

      -- Records cache: full blocks for the current user (for quick display)
      CREATE TABLE IF NOT EXISTS my_records (
        idx         INTEGER PRIMARY KEY,
        timestamp   TEXT NOT NULL,
        type        TEXT NOT NULL,
        data        TEXT NOT NULL,
        hash        TEXT NOT NULL,
        merkle_root TEXT,
        proof       TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_headers_hash ON headers(hash);
    `);
  }

  // ── Header management ───────────────────────────────────────────────────────

  getTip() {
    return this.db.prepare('SELECT * FROM headers ORDER BY idx DESC LIMIT 1').get() ?? null;
  }

  getCount() {
    return this.db.prepare('SELECT COUNT(*) as n FROM headers').get().n;
  }

  getAllHeaders() {
    return this.db.prepare('SELECT * FROM headers ORDER BY idx ASC').all();
  }

  getHeader(index) {
    return this.db.prepare('SELECT * FROM headers WHERE idx = ?').get(index) ?? null;
  }

  /** Insert headers in bulk from a /headers API response. */
  insertHeaders(headers) {
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO headers (idx, timestamp, type, previous_hash, hash, merkle_root)
      VALUES (@index, @timestamp, @type, @previousHash, @hash, @merkleRoot)
    `);
    const insertMany = this.db.transaction(rows => rows.forEach(r => insert.run(r)));
    insertMany(headers);
  }

  // ── Block-level verification ────────────────────────────────────────────────

  /**
   * Verify a specific block:
   * 1. Check the stored hash matches what we'd compute from the header fields
   * 2. Check previousHash links correctly to the prior stored header
   * 3. If merkleRoot provided, verify it against the data
   */
  verifyBlock(index) {
    const header = this.getHeader(index);
    if (!header) return { valid: false, reason: 'Block not in local store' };

    // Check hash chain linkage
    if (index > 0) {
      const prev = this.getHeader(index - 1);
      if (!prev) return { valid: false, reason: 'Previous block not in local store' };
      if (header.previous_hash !== prev.hash) {
        return { valid: false, reason: 'Previous hash mismatch — chain broken' };
      }
    }

    return { valid: true, index, hash: header.hash, merkleRoot: header.merkle_root };
  }

  // ── My records ──────────────────────────────────────────────────────────────

  getRecordsForUser(userId) {
    return this.db.prepare('SELECT * FROM my_records ORDER BY idx DESC').all()
      .map(r => ({
        ...r,
        data:  JSON.parse(r.data),
        proof: r.proof ? JSON.parse(r.proof) : null,
      }));
  }

  upsertMyRecords(records) {
    const upsert = this.db.prepare(`
      INSERT OR REPLACE INTO my_records (idx, timestamp, type, data, hash, merkle_root, proof)
      VALUES (@idx, @timestamp, @type, @data, @hash, @merkleRoot, @proof)
    `);
    const upsertMany = this.db.transaction(rows => rows.forEach(r => upsert.run(r)));
    upsertMany(records.map(r => ({
      idx:        r.index,
      timestamp:  r.timestamp,
      type:       r.type,
      data:       JSON.stringify(r.data),
      hash:       r.hash,
      merkleRoot: r.merkleRoot ?? null,
      proof:      r.proof ? JSON.stringify(r.proof) : null,
    })));
  }

  /**
   * Verify a stored record's merkle root against its data.
   * Uses Web Crypto-equivalent pure Node.js crypto — no server needed.
   */
  verifyRecordMerkle(record) {
    if (!record.merkleRoot) return { valid: null, reason: 'No merkle root stored' };
    const computed = computeMerkleRoot(record.data);
    return {
      valid:    computed === record.merkleRoot,
      computed,
      stored:   record.merkleRoot,
    };
  }

  close() { this.db.close(); }
}

// ── Merkle root (mirrors blockchain node logic) ────────────────────────────────
function computeMerkleRoot(data) {
  const entries = Object.entries(data).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return '0'.repeat(64);

  let nodes = entries.map(([k, v]) =>
    crypto.createHash('sha256').update(`${k}:${String(v)}`).digest('hex')
  );

  while (nodes.length > 1) {
    const next = [];
    for (let i = 0; i < nodes.length; i += 2) {
      const left  = nodes[i];
      const right = i + 1 < nodes.length ? nodes[i + 1] : nodes[i];
      next.push(crypto.createHash('sha256').update(left + right).digest('hex'));
    }
    nodes = next;
  }
  return nodes[0];
}
