'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

const CHAIN_URL = process.env.NEXT_PUBLIC_CHAIN_URL || 'http://localhost:4444';

type Leaf   = { key: string; value: string; hash: string };
type Step   = { position: 'left' | 'right'; hash: string };
type FieldProof = { leaf: Leaf; proof: Step[]; root: string } | null;

type ProofResponse = {
  index: number;
  hash: string;
  merkleRoot: string;
  data: Record<string, unknown>;
  proofs: Record<string, FieldProof>;
};

function shortHash(h: string) { return `${h.slice(0, 12)}…${h.slice(-12)}`; }

export default function ProofPage() {
  const { index } = useParams<{ index: string }>();
  const [result, setResult]   = useState<ProofResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    fetch(`${CHAIN_URL}/proof/${index}`)
      .then(r => { if (!r.ok) throw new Error('not found'); return r.json(); })
      .then(setResult)
      .catch(() => setError('Block not found or node offline.'))
      .finally(() => setLoading(false));
  }, [index]);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link href="/" className="text-sm text-gray-500 hover:text-gray-700">← Back to explorer</Link>
          <h1 className="font-bold text-lg">Merkle Proof · Block #{index}</h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {loading ? (
          <div className="space-y-4">{[1,2,3].map(i => <div key={i} className="h-32 bg-gray-100 rounded-xl animate-pulse" />)}</div>
        ) : error ? (
          <p className="text-red-500 text-center py-16">{error}</p>
        ) : result ? (
          <>
            {/* Block identity */}
            <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-3">
              <h2 className="font-semibold">Block Identity</h2>
              {[
                ['Block Index',  String(result.index)],
                ['Block Hash',   result.hash],
                ['Merkle Root',  result.merkleRoot],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-gray-400">{label}</p>
                  <p className="font-mono text-xs break-all text-gray-700">{value}</p>
                </div>
              ))}
              <div className="pt-2 border-t border-gray-100">
                <p className="text-xs text-gray-500">
                  The <strong>Block Hash</strong> covers the entire block including all data. The <strong>Merkle Root</strong> lets you verify any individual field without downloading anything else.
                </p>
              </div>
            </div>

            {/* Field proofs */}
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">Field-Level Merkle Proofs</h2>
              <p className="text-sm text-gray-500">
                Each field below has a cryptographic proof. To verify independently: hash the leaf value, then apply the sibling hashes in order — the final result must equal the Merkle Root above.
              </p>
              {Object.entries(result.proofs).map(([key, fp]) => (
                <div key={key} className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-mono font-semibold text-emerald-700">{key}</h3>
                    <span className="font-mono text-sm bg-gray-50 border border-gray-200 px-3 py-1 rounded-lg break-all">{String(result.data[key])}</span>
                  </div>

                  {fp ? (
                    <>
                      <div className="space-y-1">
                        <p className="text-xs text-gray-400">Leaf hash (SHA-256 of &quot;{key}:{String(result.data[key])}&quot;)</p>
                        <p className="font-mono text-xs break-all text-gray-700 bg-gray-50 p-2 rounded">{fp.leaf.hash}</p>
                      </div>

                      {fp.proof.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs text-gray-400 font-medium">Proof path ({fp.proof.length} step{fp.proof.length !== 1 ? 's' : ''})</p>
                          {fp.proof.map((step, i) => (
                            <div key={i} className="flex items-start gap-3 text-xs">
                              <span className={`shrink-0 px-2 py-0.5 rounded font-medium ${step.position === 'left' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                {step.position === 'left' ? '← sibling left' : 'sibling right →'}
                              </span>
                              <span className="font-mono break-all text-gray-600">{step.hash}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-1 pt-2 border-t border-gray-100">
                        <p className="text-xs text-gray-400">Computed root (must match Merkle Root above)</p>
                        <p className={`font-mono text-xs break-all p-2 rounded ${fp.root === result.merkleRoot ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                          {fp.root}
                          <span className="ml-2 font-sans font-bold">{fp.root === result.merkleRoot ? '✓ VALID' : '✗ MISMATCH'}</span>
                        </p>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-gray-400">No proof available for this field.</p>
                  )}
                </div>
              ))}
            </div>

            {/* How to verify independently */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
              <h2 className="font-semibold text-emerald-800 mb-2">How to verify this independently</h2>
              <ol className="text-sm text-emerald-700 space-y-1 list-decimal list-inside">
                <li>Download the Iswi verification app — it stores block headers on your device</li>
                <li>Find block #{result.index} in your local headers — it stores the Merkle Root: <code className="font-mono text-xs">{shortHash(result.merkleRoot)}</code></li>
                <li>Hash any field value above using SHA-256 with format <code className="font-mono text-xs">key:value</code></li>
                <li>Apply the sibling hashes in the proof path — the result must equal your locally stored Merkle Root</li>
                <li>If it matches, the data is genuine — verified without trusting Iswi at all</li>
              </ol>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
