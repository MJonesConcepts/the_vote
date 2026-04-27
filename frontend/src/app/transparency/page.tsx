'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, RefreshCw, CheckCircle, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';

const CHAIN_URL = process.env.NEXT_PUBLIC_BLOCKCHAIN_URL || 'http://localhost:4444';

type Block = {
  index: number;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  previousHash: string;
  hash: string;
};

type ChainResponse = {
  data: Block[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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

const TYPE_COLORS: Record<string, string> = {
  GENESIS:             'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  POST_CREATED:        'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  DRAFT_CREATED:       'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  PRIMER_CREATED:      'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  PROPOSITION_CREATED: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  COMMENT:             'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  YAY:                 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  NAY:                 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  VOTE:                'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  SNAPSHOT:            'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
};

const TYPE_LABELS: Record<string, string> = {
  ALL: 'All',
  GENESIS: 'Genesis',
  POST_CREATED: 'Post',
  DRAFT_CREATED: 'Draft',
  PRIMER_CREATED: 'Primer',
  PROPOSITION_CREATED: 'Proposition',
  COMMENT: 'Comment',
  YAY: 'Yay',
  NAY: 'Nay',
  VOTE: 'Vote',
  SNAPSHOT: 'Snapshot',
};

function summariseData(type: string, data: Record<string, unknown>): string {
  switch (type) {
    case 'GENESIS': return (data.message as string) ?? 'Genesis block';
    case 'POST_CREATED': return `Post by ${data.authorId ?? '?'}: "${(data.title as string ?? '').slice(0, 50)}"`;
    case 'DRAFT_CREATED': return `Draft by ${data.authorId ?? '?'}: "${(data.title as string ?? '').slice(0, 50)}"`;
    case 'PRIMER_CREATED': return `Primer by ${data.authorId ?? '?'}: "${(data.title as string ?? '').slice(0, 50)}"`;
    case 'PROPOSITION_CREATED': return `Proposition by ${data.authorId ?? '?'}: "${(data.title as string ?? '').slice(0, 50)}"`;
    case 'COMMENT': return data.parentId
      ? `Reply by ${data.authorId ?? '?'} on ${data.targetType ?? '?'} (to comment ${String(data.parentId).slice(0, 8)}…)`
      : `Comment by ${data.authorId ?? '?'} on ${data.targetType ?? '?'}`;
    case 'YAY': return `Yay by ${data.userId ?? '?'} on ${data.targetType ?? '?'}`;
    case 'NAY': return `Nay by ${data.userId ?? '?'} on ${data.targetType ?? '?'}`;
    case 'VOTE': return `Vote by ${data.userId ?? '?'} on proposition ${String(data.propositionId ?? '?').slice(0, 12)}…`;
    case 'SNAPSHOT': {
      const { posts, drafts, primers, propositions, comments, votes } = data as Record<string, number>;
      return `Snapshot — ${posts ?? 0} posts, ${drafts ?? 0} drafts, ${primers ?? 0} primers, ${propositions ?? 0} propositions, ${comments ?? 0} comments, ${votes ?? 0} votes`;
    }
    default: return JSON.stringify(data).slice(0, 80);
  }
}

function BlockRow({ block }: { block: Block }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-b border-border last:border-0">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors flex items-start gap-3"
      >
        <span className="text-xs text-muted-foreground font-mono mt-0.5 w-10 shrink-0">
          #{block.index}
        </span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${TYPE_COLORS[block.type] ?? 'bg-muted text-muted-foreground'}`}>
          {TYPE_LABELS[block.type] ?? block.type}
        </span>
        <span className="flex-1 text-sm text-foreground truncate">
          {summariseData(block.type, block.data)}
        </span>
        <span className="text-xs text-muted-foreground shrink-0">
          {new Date(block.timestamp).toLocaleTimeString()}
        </span>
        {expanded
          ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-2 bg-muted/20">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <span className="text-muted-foreground">Timestamp</span>
            <span className="font-mono">{new Date(block.timestamp).toISOString()}</span>
            <span className="text-muted-foreground">Hash</span>
            <span className="font-mono break-all text-[11px]">{block.hash}</span>
            <span className="text-muted-foreground">Prev Hash</span>
            <span className="font-mono break-all text-[11px]">{block.previousHash}</span>
          </div>
          <pre className="text-[11px] bg-muted rounded p-2 overflow-x-auto">
            {JSON.stringify(block.data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function TransparencyPage() {
  const { user } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';

  const [time, setTime] = useState('');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Live clock matching other pages
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const tz = (user as any)?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
      setTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }));
    };
    updateTime();
    const id = setInterval(updateTime, 10_000);
    return () => clearInterval(id);
  }, [user]);

  const fetchBlocks = useCallback(async (pg = page, q = search, t = typeFilter) => {
    try {
      const params = new URLSearchParams({ page: String(pg), limit: '30' });
      if (q) params.set('search', q);
      if (t && t !== 'ALL') params.set('type', t);
      const res = await fetch(`${CHAIN_URL}/chain?${params}`);
      if (!res.ok) throw new Error('unreachable');
      const json: ChainResponse = await res.json();
      setBlocks(json.data);
      setTotalPages(json.totalPages);
      setTotal(json.total);
      setError(null);
    } catch {
      setError('Blockchain node is offline or unreachable');
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter]);

  const fetchStats = useCallback(async () => {
    try {
      const [sRes, vRes] = await Promise.all([
        fetch(`${CHAIN_URL}/stats`),
        fetch(`${CHAIN_URL}/verify`),
      ]);
      if (sRes.ok) setStats(await sRes.json());
      if (vRes.ok) setVerify(await vRes.json());
    } catch { /* offline */ }
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchBlocks(page, search, typeFilter);
    fetchStats();
    intervalRef.current = setInterval(() => {
      fetchBlocks(page, search, typeFilter);
      fetchStats();
    }, 10_000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [page, search, typeFilter, fetchBlocks, fetchStats]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setLoading(true);
    fetchBlocks(1, search, typeFilter);
  };

  const handleType = (t: string) => {
    setTypeFilter(t);
    setPage(1);
    setLoading(true);
    fetchBlocks(1, search, t);
  };

  const handleRefresh = () => {
    setLoading(true);
    fetchBlocks(page, search, typeFilter);
    fetchStats();
  };

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* ── Header Mobile ── */}
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-primary">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/blockchain_a.png" className="w-8 h-8 object-contain translate-x-full" alt="" />
          </div>
          <div className="justify-self-end">
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Header Desktop ── */}
      <div className="hidden md:flex items-center justify-between bg-card h-14 border border-border rounded-lg mb-3 px-2 flex-shrink-0">
        <div className="flex items-center justify-between gap-40">
          <div className="text-center md:text-left">
            <span className="font-medium text-sm text-primary">Location:</span>
            <p className="font-medium text-foreground text-sm">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex flex-row items-center gap-5">
            <img src="/nav/blockchain_a.png" className="w-9 h-9 object-contain" alt="" />
            <h1 className="text-2xl font-display font-bold text-accent">The Chain</h1>
          </div>
          <ThemeToggleInline className="text-center md:text-left hidden md:block" />
        </div>
        <button
          onClick={handleRefresh}
          disabled={loading}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
        >
          <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* ── Stats strip ── */}
      {stats && (
        <div className="bg-card border border-border rounded-lg px-4 py-2 mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground flex-shrink-0">
          <span><strong className="text-foreground">{stats.totalBlocks}</strong> blocks</span>
          {stats.byType.filter(b => b.type !== 'GENESIS' && b.type !== 'SNAPSHOT').map(b => (
            <span key={b.type}>
              <strong className="text-foreground">{b.count}</strong> {TYPE_LABELS[b.type] ?? b.type}s
            </span>
          ))}
          {verify && (
            <span className={`ml-auto flex items-center gap-1 font-medium ${verify.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {verify.valid
                ? <><CheckCircle className="w-3 h-3" /> Chain intact</>
                : <><AlertCircle className="w-3 h-3" /> Tampered — block #{verify.tampered}</>}
            </span>
          )}
        </div>
      )}

      {/* ── Search + type filter ── */}
      <div className="bg-card border border-border rounded-lg px-4 py-3 mb-3 space-y-3 flex-shrink-0">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search hash, type, or data…"
              className="w-full pl-8 pr-3 py-1.5 text-sm bg-muted/50 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <button type="submit" className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {Object.keys(TYPE_LABELS).map(t => (
            <button
              key={t}
              onClick={() => handleType(t)}
              className={`text-xs px-2.5 py-0.5 rounded-full border transition-colors ${
                typeFilter === t
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/30 text-muted-foreground border-border hover:bg-muted/60'
              }`}
            >
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {/* ── Block list ── */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-card border border-border rounded-lg">
        {error ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-center px-6">
            <AlertCircle className="w-10 h-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <p className="text-xs text-muted-foreground/70">
              Start the blockchain node: <code className="bg-muted px-1 py-0.5 rounded">npm start</code> in <code className="bg-muted px-1 py-0.5 rounded">blockchain-node/</code>
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-6 h-6 text-muted-foreground animate-spin" />
          </div>
        ) : blocks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-sm text-muted-foreground">
            <Shield className="w-10 h-10 mb-3 text-muted-foreground/30" />
            No blocks match your filter.
          </div>
        ) : (
          <>
            <div className="text-xs text-muted-foreground px-4 py-2 border-b border-border">
              {total} block{total !== 1 ? 's' : ''} · newest first · auto-refreshes every 10s
            </div>
            {blocks.map(b => <BlockRow key={b.index} block={b} />)}
          </>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 py-4 border-t border-border">
            <button
              disabled={page === 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="text-xs text-muted-foreground">Page {page} of {totalPages}</span>
            <button
              disabled={page === totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
