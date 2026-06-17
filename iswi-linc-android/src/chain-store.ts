import * as SQLite from 'expo-sqlite';

export interface ChainHeader {
  idx: number;
  timestamp: string;
  type: string;
  previous_hash: string;
  hash: string;
  merkle_root: string | null;
}

export interface MyRecord {
  idx: number;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  hash: string;
  merkle_root: string | null;
  proof: unknown | null;
}

interface ApiHeader {
  index: number;
  timestamp: string;
  type: string;
  previousHash: string;
  hash: string;
  merkleRoot?: string | null;
}

interface ApiRecord {
  index: number;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  hash: string;
  merkleRoot?: string | null;
  proof?: unknown | null;
}

let _db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync('chain.db');
  await _db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS headers (
      idx           INTEGER PRIMARY KEY,
      timestamp     TEXT    NOT NULL,
      type          TEXT    NOT NULL,
      previous_hash TEXT    NOT NULL,
      hash          TEXT    NOT NULL UNIQUE,
      merkle_root   TEXT
    );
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
  return _db;
}

export async function getTip(): Promise<ChainHeader | null> {
  const d = await getDb();
  return (await d.getFirstAsync<ChainHeader>('SELECT * FROM headers ORDER BY idx DESC LIMIT 1')) ?? null;
}

export async function getCount(): Promise<number> {
  const d = await getDb();
  const row = await d.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM headers');
  return row?.n ?? 0;
}

export async function getAllHeaders(): Promise<ChainHeader[]> {
  const d = await getDb();
  return d.getAllAsync<ChainHeader>('SELECT * FROM headers ORDER BY idx ASC');
}

export async function insertHeaders(headers: ApiHeader[]): Promise<void> {
  const d = await getDb();
  await d.withTransactionAsync(async () => {
    for (const h of headers) {
      await d.runAsync(
        'INSERT OR IGNORE INTO headers (idx, timestamp, type, previous_hash, hash, merkle_root) VALUES (?, ?, ?, ?, ?, ?)',
        [h.index, h.timestamp, h.type, h.previousHash, h.hash, h.merkleRoot ?? null],
      );
    }
  });
}

export async function getMyRecords(): Promise<MyRecord[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{
    idx: number; timestamp: string; type: string;
    data: string; hash: string; merkle_root: string | null; proof: string | null;
  }>('SELECT * FROM my_records ORDER BY idx DESC');
  return rows.map(r => ({
    ...r,
    data:  JSON.parse(r.data),
    proof: r.proof ? JSON.parse(r.proof) : null,
  }));
}

export async function upsertMyRecords(records: ApiRecord[]): Promise<void> {
  const d = await getDb();
  await d.withTransactionAsync(async () => {
    for (const r of records) {
      await d.runAsync(
        'INSERT OR REPLACE INTO my_records (idx, timestamp, type, data, hash, merkle_root, proof) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [r.index, r.timestamp, r.type, JSON.stringify(r.data), r.hash, r.merkleRoot ?? null, r.proof ? JSON.stringify(r.proof) : null],
      );
    }
  });
}
