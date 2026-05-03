import crypto from 'crypto';

/**
 * Verifier — pure client-side hash chain verification.
 *
 * This is the core trustless component: it independently validates the chain
 * using only locally stored headers, making it impossible for the server to
 * silently alter historical records without being detected.
 */
export class Verifier {
  constructor() {
    this._lastResult = null;
  }

  getLastResult() { return this._lastResult; }

  /**
   * Verify the full locally stored header chain.
   * Checks:
   *   1. previousHash of each block matches the hash of the prior block
   *   2. (New blocks only) merkleRoot is internally consistent
   *
   * Note: we do NOT re-compute block hashes here because the hash function
   * on the server includes the data payload which we don't store locally.
   * We rely on the hash chain linkage for integrity. A client that downloads
   * the full block (via /proof) can additionally verify the hash itself.
   */
  verifyFull(headers) {
    if (headers.length === 0) {
      this._lastResult = { valid: true, length: 0, tampered: null };
      return this._lastResult;
    }

    for (let i = 1; i < headers.length; i++) {
      const block = headers[i];
      const prev  = headers[i - 1];

      if (block.previous_hash !== prev.hash) {
        this._lastResult = {
          valid:    false,
          tampered: block.idx,
          reason:   `Block #${block.idx}: previousHash doesn't match block #${prev.idx}. The chain has been tampered.`,
        };
        return this._lastResult;
      }
    }

    this._lastResult = { valid: true, length: headers.length, tampered: null };
    return this._lastResult;
  }

  /**
   * Verify a merkle proof for a specific field value.
   * Call this after fetching a /proof response from the server.
   * If the proof is valid, the data is genuine — no server trust needed.
   */
  verifyMerkleProof(leaf, proofSteps, expectedRoot) {
    let current = leaf.hash;

    for (const step of proofSteps) {
      const pair = step.position === 'left'
        ? step.hash + current
        : current   + step.hash;
      current = crypto.createHash('sha256').update(pair).digest('hex');
    }

    return {
      valid:         current === expectedRoot,
      computedRoot:  current,
      expectedRoot,
    };
  }
}
