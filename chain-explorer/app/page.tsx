'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

function isStagingHost() {
  return typeof window !== 'undefined' && window.location.hostname.includes('staging-chain');
}

function chainUrl() {
  if (process.env.NEXT_PUBLIC_CHAIN_URL) return process.env.NEXT_PUBLIC_CHAIN_URL;
  if (isStagingHost()) return 'https://chain-staging.iswi.co.za';
  return typeof window === 'undefined' ? 'http://localhost:4444' : 'https://chain.iswi.co.za';
}

function apiUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (isStagingHost()) return 'https://api-staging.iswi.co.za/api/v1';
  return typeof window === 'undefined' ? 'http://localhost:3001/api/v1' : 'https://api.iswi.co.za/api/v1';
}

function explorerHostLabel() {
  if (process.env.NEXT_PUBLIC_EXPLORER_HOST) return process.env.NEXT_PUBLIC_EXPLORER_HOST;
  if (typeof window !== 'undefined') return window.location.hostname;
  return 'chain.iswi.co.za';
}

type Block = {
  index: number;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  previousHash: string;
  hash: string;
  merkleRoot: string | null;
};

type Stats = {
  totalBlocks: number;
  latestBlock: Block | null;
  byType: { type: string; count: number }[];
};

type VerifyResult = {
  valid: boolean;
  length: number;
  tampered: number | null;
  reason?: string;
};

const TYPE_COLOURS: Record<string, string> = {
  GENESIS:             'bg-purple-100 text-purple-800',
  VOTE:                'bg-emerald-100 text-emerald-800',
  POST_CREATED:        'bg-blue-100 text-blue-800',
  DRAFT_CREATED:       'bg-yellow-100 text-yellow-800',
  PRIMER_CREATED:      'bg-orange-100 text-orange-800',
  PROPOSITION_CREATED: 'bg-red-100 text-red-800',
  COMMENT:             'bg-gray-100 text-gray-800',
  YAY:                 'bg-green-100 text-green-800',
  NAY:                 'bg-rose-100 text-rose-800',
  SNAPSHOT:            'bg-indigo-100 text-indigo-800',
};

function shortHash(h: string) { return `${h.slice(0, 8)}…${h.slice(-8)}`; }
function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function ChainExplorer() {
  const [blocks, setBlocks]         = useState<Block[]>([]);
  const [stats, setStats]           = useState<Stats | null>(null);
  const [verify, setVerify]         = useState<VerifyResult | null>(null);
  const [nodeCount, setNodeCount]   = useState<{ total: number; online: number } | null>(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [page, setPage]             = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch]         = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [lookup, setLookup]         = useState('');
  const [lookupResult, setLookupResult] = useState<Block[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [expanded, setExpanded]     = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      if (typeFilter !== 'ALL') params.set('type', typeFilter);
      const [chainRes, statsRes, verifyRes, nodeRes] = await Promise.all([
        fetch(`${chainUrl()}/chain?${params}`),
        fetch(`${chainUrl()}/stats`),
        fetch(`${chainUrl()}/verify`),
        fetch(`${apiUrl()}/nodes/count`),
      ]);
      if (!chainRes.ok) throw new Error('unreachable');
      const chain = await chainRes.json();
      setBlocks(chain.data);
      setTotalPages(chain.totalPages);
      if (statsRes.ok)  setStats(await statsRes.json());
      if (verifyRes.ok) setVerify(await verifyRes.json());
      if (nodeRes.ok) { const nj = await nodeRes.json(); setNodeCount(nj.data); }
      setError(null);
    } catch {
      setError('Cannot reach blockchain node — it may be offline.');
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter]);

  useEffect(() => { load(); }, [load]);

  async function doLookup() {
    if (!lookup.trim()) return;
    setLookupLoading(true);
    setLookupResult(null);
    try {
      const res = await fetch(`${chainUrl()}/record?userId=${encodeURIComponent(lookup.trim())}`);
      const json = await res.json();
      setLookupResult(json.data ?? []);
    } catch { setLookupResult([]); }
    finally  { setLookupLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/iswi-linc-icon.png" alt="Iswi-linc" className="w-8 h-8 rounded-lg shrink-0" />
            <div>
              <h1 className="font-bold text-lg leading-none">Iswi-Linc</h1>
              <p className="text-xs text-gray-500">{explorerHostLabel()} - public audit ledger</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {nodeCount && (
              <Link href="/nodes" className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors">
                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                {nodeCount.online} node{nodeCount.online !== 1 ? 's' : ''} healthy · {nodeCount.total} total
              </Link>
            )}
            {verify && (
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${verify.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                <span className={`w-2 h-2 rounded-full shrink-0 ${verify.valid ? 'bg-emerald-500' : 'bg-red-500'}`} />
                {verify.valid ? `Chain valid · ${verify.length} blocks` : `TAMPERED at block ${verify.tampered}`}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {[
              { label: 'Total Blocks',  value: stats.totalBlocks.toLocaleString() },
              { label: 'Total Votes',   value: (stats.byType.find(b => b.type === 'VOTE')?.count ?? 0).toLocaleString() },
              { label: 'Latest Block',  value: stats.latestBlock ? `#${stats.latestBlock.index}` : '—' },
              { label: 'Last Activity', value: stats.latestBlock ? timeAgo(stats.latestBlock.timestamp) : '—' },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white border border-gray-200 rounded-xl p-4">
                <p className="text-xs text-gray-500 mb-1">{label}</p>
                <p className="text-2xl font-bold text-emerald-600">{value}</p>
              </div>
            ))}
            {/* Node count — links to full node list */}
            <Link href="/nodes" className="bg-white border border-blue-200 rounded-xl p-4 hover:border-blue-400 transition-colors group">
              <p className="text-xs text-gray-500 mb-1">Verification Nodes</p>
              <p className="text-2xl font-bold text-blue-600">
                {nodeCount ? nodeCount.online : '—'}
                <span className="text-sm font-normal text-gray-400 ml-1">healthy</span>
              </p>
              <p className="text-xs text-blue-500 group-hover:underline mt-1">
                {nodeCount ? `${nodeCount.total} total →` : ''}
              </p>
            </Link>
          </div>
        )}

        {/* Vote lookup */}
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="font-semibold text-lg mb-1">Verify Your Vote</h2>
          <p className="text-sm text-gray-500 mb-4">Enter your user ID to find every on-chain record linked to your account, with cryptographic merkle proof for each.</p>
          <div className="flex gap-2">
            <input value={lookup} onChange={e => setLookup(e.target.value)} onKeyDown={e => e.key === 'Enter' && doLookup()}
              placeholder="Your user ID…"
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <button onClick={doLookup} disabled={lookupLoading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium disabled:opacity-50">
              {lookupLoading ? 'Searching…' : 'Look up'}
            </button>
          </div>
          {lookupResult !== null && (
            <div className="mt-4 space-y-3">
              {lookupResult.length === 0
                ? <p className="text-sm text-gray-500">No on-chain records found for that ID.</p>
                : lookupResult.map(b => (
                  <div key={b.index} className="border border-gray-200 rounded-lg p-4 text-sm space-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLOURS[b.type] ?? 'bg-gray-100 text-gray-700'}`}>{b.type}</span>
                      <span className="text-gray-500">Block #{b.index} · {new Date(b.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="font-mono text-xs text-gray-500 break-all">Hash: {b.hash}</p>
                    {b.merkleRoot && <p className="font-mono text-xs text-gray-500 break-all">Merkle Root: {b.merkleRoot}</p>}
                    <pre className="bg-gray-50 rounded p-2 text-xs overflow-x-auto">{JSON.stringify(b.data, null, 2)}</pre>
                    <Link href={`/proof/${b.index}`} className="text-emerald-600 hover:underline text-xs">View full merkle proof →</Link>
                  </div>
                ))
              }
            </div>
          )}
        </div>

        {/* Chain browser */}
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <h2 className="font-semibold text-lg mr-auto">Block Chain</h2>
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search hash, data…"
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 w-44" />
            <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
              <option value="ALL">All types</option>
              {Object.keys(TYPE_COLOURS).map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <button onClick={load} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">↻ Refresh</button>
          </div>

          {error ? (
            <p className="text-center py-12 text-red-500">{error}</p>
          ) : loading ? (
            <div className="space-y-3">{[1,2,3,4,5].map(i => <div key={i} className="h-14 bg-gray-100 rounded-lg animate-pulse" />)}</div>
          ) : blocks.length === 0 ? (
            <p className="text-center py-12 text-gray-500">No blocks found.</p>
          ) : (
            <div className="space-y-2">
              {blocks.map(block => (
                <div key={block.index} className="border border-gray-200 rounded-lg overflow-hidden">
                  <button onClick={() => setExpanded(expanded === block.index ? null : block.index)}
                    className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-gray-50 transition-colors">
                    <span className="text-gray-400 font-mono text-sm w-10 shrink-0">#{block.index}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${TYPE_COLOURS[block.type] ?? 'bg-gray-100 text-gray-700'}`}>{block.type}</span>
                    <span className="font-mono text-xs text-gray-500 truncate flex-1">{shortHash(block.hash)}</span>
                    <span className="text-xs text-gray-400 shrink-0">{timeAgo(block.timestamp)}</span>
                    <span className="text-gray-400 text-xs">{expanded === block.index ? '▲' : '▼'}</span>
                  </button>
                  {expanded === block.index && (
                    <div className="px-4 pb-4 pt-2 border-t border-gray-100 space-y-3 text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          ['Timestamp',     new Date(block.timestamp).toLocaleString()],
                          ['Hash',          block.hash],
                          ['Previous Hash', block.previousHash],
                          ['Merkle Root',   block.merkleRoot ?? 'N/A (pre-v2 block)'],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <p className="text-xs text-gray-400 mb-0.5">{label}</p>
                            <p className="font-mono text-xs break-all text-gray-700">{value}</p>
                          </div>
                        ))}
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 mb-1">Data</p>
                        <pre className="bg-gray-50 rounded p-3 text-xs overflow-x-auto">{JSON.stringify(block.data, null, 2)}</pre>
                      </div>
                      <Link href={`/proof/${block.index}`} className="inline-block text-emerald-600 hover:underline text-xs font-medium">View merkle proof →</Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-6">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50">← Prev</button>
              <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50">Next →</button>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-gray-200 mt-16 py-6 text-center text-xs text-gray-400">
        Iswi Chain Explorer · Publicly auditable · No login required ·{' '}
        <a href="https://iswi.co.za" className="hover:underline">iswi.co.za</a>
      </footer>
    </div>
  );
}
