import Link from 'next/link';

// CHAIN_API_URL is a server-only var pointing to the blockchain node directly.
// Falls back to the public NEXT_PUBLIC_CHAIN_URL if not set.
const CHAIN_URL = process.env.CHAIN_API_URL
  || process.env.NEXT_PUBLIC_CHAIN_URL
  || 'https://api.iswi.co.za/blockchain';

type Leaf       = { key: string; value: string; hash: string };
type Step       = { position: 'left' | 'right'; hash: string };
type FieldProof = { leaf: Leaf; proof: Step[]; root: string } | null;

type ProofResponse = {
  index:     number;
  hash:      string;
  merkleRoot: string;
  data:      Record<string, unknown>;
  proofs:    Record<string, FieldProof>;
};

function shortHash(h: string) { return `${h.slice(0, 12)}…${h.slice(-12)}`; }

export default async function ProofPage({ params }: { params: Promise<{ index: string }> }) {
  const { index } = await params;

  let result: ProofResponse | null = null;
  let error: string | null = null;

  try {
    const res = await fetch(`${CHAIN_URL}/proof/${index}`, { cache: 'no-store' });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} from ${CHAIN_URL} — ${body.slice(0, 200)}`);
    }
    result = await res.json();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link href="/" className="text-sm text-gray-500 hover:text-gray-700">← Back to explorer</Link>
          <div className="flex items-center gap-2">
            <img src="/iswi-linc-icon.png" alt="" className="w-6 h-6 rounded" />
            <h1 className="font-bold text-lg">Merkle Proof · Block #{index}</h1>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {error ? (
          <p className="text-red-500 text-center py-16">{error}</p>
        ) : result ? (
          <>
            <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-3">
              <h2 className="font-semibold">Block Identity</h2>
              {(
                [
                  ['Block Index', String(result.index)],
                  ['Block Hash',  result.hash],
                  ['Merkle Root', result.merkleRoot],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-gray-400">{label}</p>
                  <p className="font-mono text-xs break-all text-gray-700">{value}</p>
                </div>
              ))}
              <div className="pt-2 border-t border-gray-100">
                <p className="text-xs text-gray-500">
                  The <strong>Block Hash</strong> covers the entire block. The <strong>Merkle Root</strong> lets you verify any individual field without downloading anything else.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="font-semibold text-lg">Field-Level Merkle Proofs</h2>
              <p className="text-sm text-gray-500">
                Each field has a cryptographic proof. Hash the leaf value, apply sibling hashes in order — the result must equal the Merkle Root above.
              </p>
              {Object.entries(result.proofs).map(([key, fp]) => (
                <div key={key} className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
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

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
              <h2 className="font-semibold text-emerald-800 mb-2">How to verify this independently</h2>
              <ol className="text-sm text-emerald-700 space-y-1 list-decimal list-inside">
                <li>Download <strong>Iswi-Linc</strong> — it stores block headers on your device</li>
                <li>Find block #{result.index} in your local headers — it stores Merkle Root: <code className="font-mono text-xs">{shortHash(result.merkleRoot)}</code></li>
                <li>Hash any field using SHA-256 with format <code className="font-mono text-xs">key:value</code></li>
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
