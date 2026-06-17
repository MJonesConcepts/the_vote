import type { ChainHeader } from './chain-store';

export interface VerifyResult {
  valid: boolean;
  length?: number;
  tampered?: number | null;
  reason?: string;
}

export function verifyChain(headers: ChainHeader[]): VerifyResult {
  if (headers.length === 0) return { valid: true, length: 0, tampered: null };

  for (let i = 1; i < headers.length; i++) {
    const block = headers[i];
    const prev  = headers[i - 1];
    if (block.previous_hash !== prev.hash) {
      return {
        valid:    false,
        tampered: block.idx,
        reason:   `Block #${block.idx}: previousHash doesn't match block #${prev.idx}. Chain has been tampered.`,
      };
    }
  }

  return { valid: true, length: headers.length, tampered: null };
}
