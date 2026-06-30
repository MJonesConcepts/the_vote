'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, RefreshCw, CheckCircle, AlertCircle, ChevronDown, ChevronUp, User } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';
import { API_URL, getToken } from '@/lib/api';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';

const PROD_HOSTS = new Set(['home.iswi.co.za', 'www.iswi.co.za', 'iswi.co.za']);

function isProdHost() {
  return typeof window !== 'undefined' && PROD_HOSTS.has(window.location.hostname);
}

function defaultChainUrl() {
  if (API_URL.includes('api-staging.iswi.co.za')) return 'https://api-staging.iswi.co.za/blockchain';
  if (API_URL.includes('localhost') || API_URL.includes('127.0.0.1')) return 'http://localhost:4444';
  return 'https://api.iswi.co.za/blockchain';
}

function resolveChainUrl() {
  if (isProdHost()) return 'https://api.iswi.co.za/blockchain';
  return process.env.NEXT_PUBLIC_BLOCKCHAIN_URL || defaultChainUrl();
}

function resolveExplorerUrl() {
  if (isProdHost()) return 'https://chain.iswi.co.za';
  return process.env.NEXT_PUBLIC_EXPLORER_URL || (API_URL.includes('api-staging.iswi.co.za') ? 'https://staging-chain.iswi.co.za' : 'https://chain.iswi.co.za');
}

const CHAIN_URL = resolveChainUrl();
const EXPLORER_URL = resolveExplorerUrl();

type Block = {
  index: number;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
  previousHash: string;
  hash: string;
  merkleRoot?: string | null;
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

function getTargetHref(data: Record<string, unknown>): string | null {
  const id = String(data.targetId ?? '');
  if (!id) return null;
  switch (String(data.targetType ?? '')) {
    case 'post': return `/posts/${id}`;
    case 'primer': return `/primers/${id}`;
    case 'draft': return `/drafts/${id}`;
    case 'proposition': return `/propositions/${id}`;
    default: return null;
  }
}

function describeBlock(block: Block): { action: string; href: string | null } {
  const d = block.data;
  switch (block.type) {
    case 'POST_CREATED':
      return { action: `posted "${String(d.title ?? 'a post').slice(0, 60)}"`, href: d.postId ? `/posts/${d.postId}` : null };
    case 'DRAFT_CREATED':
      return { action: `created draft "${String(d.title ?? 'a draft').slice(0, 60)}"`, href: d.draftId ? `/drafts/${d.draftId}` : null };
    case 'PRIMER_CREATED':
      return { action: `created primer "${String(d.title ?? 'a primer').slice(0, 60)}"`, href: d.primerId ? `/primers/${d.primerId}` : null };
    case 'PROPOSITION_CREATED':
      return { action: `created proposition "${String(d.title ?? 'a proposition').slice(0, 60)}"`, href: d.propositionId ? `/propositions/${d.propositionId}` : null };
    case 'YAY':
      return { action: `yayed a ${d.targetType ?? 'item'}`, href: getTargetHref(d) };
    case 'NAY':
      return { action: `nayed a ${d.targetType ?? 'item'}`, href: getTargetHref(d) };
    case 'VOTE':
      return { action: 'voted on a proposition', href: d.propositionId ? `/propositions/${d.propositionId}` : null };
    case 'COMMENT': {
      const base = d.parentId ? `replied to a comment on a ${d.targetType}` : `commented on a ${d.targetType}`;
      return { action: base, href: getTargetHref(d) };
    }
    case 'SNAPSHOT': {
      const s = d as Record<string, number>;
      return { action: `snapshot — ${s.posts ?? 0}p ${s.drafts ?? 0}d ${s.primers ?? 0}pr ${s.propositions ?? 0}prop ${s.comments ?? 0}c ${s.yays ?? 0}y ${s.nays ?? 0}n ${s.votes ?? 0}v`, href: null };
    }
    case 'GENESIS':
      return { action: String(d.message ?? 'Genesis block'), href: null };
    default:
      return { action: JSON.stringify(d).slice(0, 80), href: null };
  }
}

function actorId(block: Block): string | null {
  return String(block.data.userId ?? block.data.authorId ?? '') || null;
}

function BlockRow({ block, userMap, isAuthenticated }: { block: Block; userMap: Map<string, string>; isAuthenticated: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { action, href } = describeBlock(block);
  const actor = actorId(block);
  const actorName = isAuthenticated
    ? (actor ? (userMap.get(actor) ?? `…${actor.slice(-6)}`) : 'System')
    : (actor ? 'Member' : 'System');
  const isSystem = block.type === 'SNAPSHOT' || block.type === 'GENESIS';

  return (
    <div className="border-b border-border last:border-0">
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors flex items-start gap-3"
      >
        <span className="text-xs text-muted-foreground font-mono mt-0.5 w-10 shrink-0">
          #{block.index}
        </span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${TYPE_COLORS[block.type] ?? 'bg-muted text-muted-foreground'}`}>
          {TYPE_LABELS[block.type] ?? block.type}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-foreground truncate">
            {!isSystem && <span className="font-medium text-primary">{actorName} </span>}
            <span className="text-foreground/80">{action}</span>
          </p>
          {href && (
            <Link
              href={href}
              onClick={e => e.stopPropagation()}
              className="text-xs text-primary/70 hover:text-primary hover:underline"
            >
              View →
            </Link>
          )}
        </div>
        <span className="text-xs text-muted-foreground shrink-0 mt-0.5">
          {new Date(block.timestamp).toLocaleTimeString()}
        </span>
        {expanded
          ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-2 bg-muted/20">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <span className="text-muted-foreground">Timestamp</span>
            <span className="font-mono">{new Date(block.timestamp).toISOString()}</span>
            {actor && (
              <>
                <span className="text-muted-foreground">Actor</span>
                <span className="font-mono">{actorName} ({actor})</span>
              </>
            )}
            <span className="text-muted-foreground">Hash</span>
            <span className="font-mono break-all text-[11px]">{block.hash}</span>
            <span className="text-muted-foreground">Prev Hash</span>
            <span className="font-mono break-all text-[11px]">{block.previousHash}</span>
            {block.merkleRoot && (
              <>
                <span className="text-muted-foreground">Merkle Root</span>
                <span className="font-mono break-all text-[11px]">{block.merkleRoot}</span>
              </>
            )}
          </div>
          <div className="flex items-center justify-between">
            <pre className="text-[11px] bg-muted rounded p-2 overflow-x-auto flex-1">
              {JSON.stringify(block.data, null, 2)}
            </pre>
          </div>
          <a
            href={`${EXPLORER_URL}/proof/${block.index}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
          >
            View merkle proof →
          </a>
        </div>
      )}
    </div>
  );
}

export default function IswiLincPage() {
  const { user, isAuthenticated } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';

  const [time, setTime] = useState('');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [nodeCount, setNodeCount] = useState<{ total: number; online: number } | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [showMine, setShowMine] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userMap, setUserMap] = useState<Map<string, string>>(new Map());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  // Resolve userIds to display names
  useEffect(() => {
    const ids = new Set<string>();
    blocks.forEach(b => {
      const id = actorId(b);
      if (id) ids.add(id);
    });
    const unknown = Array.from(ids).filter(id => !userMap.has(id));
    if (unknown.length === 0) return;

    const token = getToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    Promise.all(
      unknown.map(async id => {
        try {
          const res = await fetch(`${API_URL}/users/${id}`, { headers });
          if (!res.ok) return [id, `…${id.slice(-6)}`] as [string, string];
          const json = await res.json();
          const name = json?.data?.displayName ?? json?.data?.username ?? `…${id.slice(-6)}`;
          return [id, name] as [string, string];
        } catch {
          return [id, `…${id.slice(-6)}`] as [string, string];
        }
      })
    ).then(entries => {
      setUserMap(prev => {
        const next = new Map(prev);
        entries.forEach(([id, name]) => next.set(id, name));
        return next;
      });
    });
  }, [blocks]);

  const effectiveSearch = showMine && user?.id ? user.id : search;

  const fetchBlocks = useCallback(async (pg = page, q = effectiveSearch, t = typeFilter) => {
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
  }, [page, effectiveSearch, typeFilter]);

  const fetchStats = useCallback(async () => {
    try {
      const [sRes, vRes, nRes] = await Promise.all([
        fetch(`${CHAIN_URL}/stats`),
        fetch(`${CHAIN_URL}/verify`),
        fetch(`${API_URL}/nodes/count`),
      ]);
      if (sRes.ok) setStats(await sRes.json());
      if (vRes.ok) setVerify(await vRes.json());
      if (nRes.ok) { const nj = await nRes.json(); setNodeCount(nj.data); }
    } catch { /* offline */ }
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchBlocks(page, effectiveSearch, typeFilter);
    fetchStats();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      fetchBlocks(page, effectiveSearch, typeFilter);
      fetchStats();
    }, 10_000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [page, effectiveSearch, typeFilter, fetchBlocks, fetchStats]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setShowMine(false);
    setPage(1);
    setLoading(true);
    fetchBlocks(1, search, typeFilter);
  };

  const handleType = (t: string) => {
    setTypeFilter(t);
    setPage(1);
    setLoading(true);
  };

  const handleRefresh = () => {
    setLoading(true);
    fetchBlocks(page, effectiveSearch, typeFilter);
    fetchStats();
  };

  const toggleMine = () => {
    setShowMine(v => !v);
    setSearch('');
    setPage(1);
    setLoading(true);
  };

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* ── Header Mobile ── */}
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/blockchain_a.png" className="w-8 h-8 object-contain translate-x-full dark:hidden" alt="" />
            <img src="/nav/blockchain_iw.png" className="hidden w-8 h-8 object-contain translate-x-full dark:block" alt="" />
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
      <div className="hidden md:flex items-center justify-between gap-3 bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-5">
          <div className="min-w-0 text-center md:text-left">
            <span className="font-medium text-sm text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-sm truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex shrink-0 flex-row items-center gap-3">
            <img src="/nav/blockchain_a.png" className="w-9 h-9 object-contain dark:hidden" alt="" />
            <img src="/nav/blockchain_iw.png" className="hidden w-9 h-9 object-contain dark:block" alt="" />
            <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Iswi-Linc</h1>
          </div>
          <ThemeToggleInline className="shrink-0 text-center md:text-left hidden md:block" />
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
          <a
            href={`${EXPLORER_URL}/nodes`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
          >
            <span className={`w-2 h-2 rounded-full inline-block ${nodeCount && nodeCount.online > 0 ? 'bg-blue-500' : 'bg-gray-400'}`} />
            {nodeCount ? `${nodeCount.online} node${nodeCount.online !== 1 ? 's' : ''} healthy` : 'Nodes'}
          </a>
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
        <div className="flex gap-2">
          <form onSubmit={handleSearch} className="flex gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={e => { setSearch(e.target.value); if (showMine) setShowMine(false); }}
                placeholder="Search hash, type, or data…"
                disabled={showMine}
                className="w-full pl-8 pr-3 py-1.5 text-sm bg-muted/50 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
              />
            </div>
            <button type="submit" disabled={showMine} className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
              Search
            </button>
          </form>
          {isAuthenticated && (
            <button
              onClick={toggleMine}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                showMine
                  ? 'bg-accent text-accent-foreground border-accent'
                  : 'bg-muted/30 text-muted-foreground border-border hover:bg-muted/60'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              My Activity
            </button>
          )}
        </div>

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
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-6 h-6 text-muted-foreground animate-spin" />
          </div>
        ) : blocks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-sm text-muted-foreground">
            <img src="/nav/blockchain_a.png" alt="" className="w-10 h-10 mb-3 opacity-30" />
            {showMine ? 'No activity recorded for your account yet.' : 'No blocks match your filter.'}
          </div>
        ) : (
          <>
            <div className="text-xs text-muted-foreground px-4 py-2 border-b border-border flex items-center gap-2">
              <span>{total} block{total !== 1 ? 's' : ''}</span>
              {showMine && <span className="text-accent font-medium">· My Activity</span>}
              <span className="ml-auto">newest first · auto-refreshes every 10s</span>
            </div>
            {blocks.map(b => <BlockRow key={b.index} block={b} userMap={userMap} isAuthenticated={isAuthenticated} />)}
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
