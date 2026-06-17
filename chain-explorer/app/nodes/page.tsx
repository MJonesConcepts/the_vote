'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

function apiUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined' && window.location.hostname.includes('staging-chain')) {
    return 'https://api-staging.iswi.co.za/api/v1';
  }
  return typeof window === 'undefined' ? 'http://localhost:3001/api/v1' : 'https://api.iswi.co.za/api/v1';
}

type Node = {
  id: string;
  nodeId: string;
  computeType: 'mobile' | 'desktop' | 'datacenter';
  region: string;
  ipPrefix: string;
  ipAddress: string;
  version: string;
  healthy: boolean;
  firstSeen: string;
  lastSeen: string;
};

const TYPE_LABELS: Record<string, string> = {
  mobile:     '📱 Mobile',
  desktop:    '🖥️ Desktop',
  datacenter: '🏢 Data Center',
};

const TYPE_COLOURS: Record<string, string> = {
  mobile:     'bg-purple-100 text-purple-800',
  desktop:    'bg-blue-100 text-blue-800',
  datacenter: 'bg-orange-100 text-orange-800',
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function NodesPage() {
  const [nodes, setNodes]     = useState<Node[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    fetch(`${apiUrl()}/nodes`)
      .then(r => r.json())
      .then(j => { setNodes(j.data ?? []); setLoading(false); })
      .catch(() => { setError('Could not load node list.'); setLoading(false); });
  }, []);

  const healthy  = nodes.filter(n => n.healthy).length;
  const inactive = nodes.length - healthy;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link href="/" className="text-gray-500 hover:text-gray-900 text-sm">← Explorer</Link>
          <div>
            <h1 className="font-bold text-lg leading-none">Verification Nodes</h1>
            <p className="text-xs text-gray-500">Independent nodes syncing and verifying the Iswi blockchain</p>
          </div>
          {!loading && (
            <div className="ml-auto flex items-center gap-2 text-sm">
              <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />{healthy} healthy
              </span>
              <span className="text-gray-400">·</span>
              <span className="text-gray-500">{inactive} inactive</span>
              <span className="text-gray-400">·</span>
              <span className="text-gray-500">{nodes.length} total</span>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <p className="text-sm text-gray-600 mb-6">
          Each node independently downloads and cryptographically verifies the full block header chain.
          The more nodes there are, the harder it becomes to tamper with any historical record undetected.
          A node is <strong>healthy</strong> if it has verified the chain within the last 3 hours
          (15 minutes for data centre nodes).
        </p>

        {loading && <p className="text-gray-400 text-sm">Loading…</p>}
        {error   && <p className="text-red-500 text-sm">{error}</p>}

        {!loading && !error && nodes.length === 0 && (
          <p className="text-gray-400 text-sm">No nodes registered yet. Download Iswi-linc to become the first.</p>
        )}

        {!loading && nodes.length > 0 && (
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Node ID</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Type</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Region</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">IP</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Version</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">First seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {nodes.map(n => (
                  <tr key={n.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      {n.healthy ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Healthy as of {timeAgo(n.lastSeen)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                          Last seen {timeAgo(n.lastSeen)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[120px]">
                      <div className="group relative">
                        <span className="font-mono text-xs text-gray-600 block truncate cursor-default">
                          {n.nodeId.slice(0, 10)}…
                        </span>
                        <div className="pointer-events-none absolute bottom-full left-0 mb-1 hidden group-hover:block z-20 bg-gray-900 text-white text-xs rounded px-2 py-1 whitespace-nowrap shadow-lg">
                          {n.nodeId}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLOURS[n.computeType] ?? 'bg-gray-100 text-gray-700'}`}>
                        {TYPE_LABELS[n.computeType] ?? n.computeType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{n.region}</td>
                    <td className="px-4 py-3 max-w-[110px]">
                      <div className="group relative">
                        <span className="font-mono text-xs text-gray-500 block truncate cursor-default">
                          {n.ipPrefix}
                        </span>
                        {n.ipAddress && (
                          <div className="pointer-events-none absolute bottom-full left-0 mb-1 hidden group-hover:block z-20 bg-gray-900 text-white text-xs rounded px-2 py-1 whitespace-nowrap shadow-lg">
                            {n.ipAddress}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{n.version}</td>
                    <td className="px-4 py-3 text-gray-400">{new Date(n.firstSeen).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
