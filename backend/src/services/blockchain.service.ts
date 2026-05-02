/**
 * Blockchain client — fires-and-forgets events to the tamper-evident audit node.
 * The node runs on port 4444 (outside this app).  All failures are silent so
 * that a down audit node never breaks the main app.
 */

const getChainUrl = () => process.env.BLOCKCHAIN_URL || 'http://localhost:4444';

type BlockType =
  | 'POST_CREATED'
  | 'DRAFT_CREATED'
  | 'PRIMER_CREATED'
  | 'PROPOSITION_CREATED'
  | 'COMMENT'
  | 'YAY'
  | 'NAY'
  | 'VOTE'
  | 'SNAPSHOT';

async function record(type: BlockType, data: Record<string, unknown>): Promise<void> {
  try {
    const res = await fetch(`${getChainUrl()}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`[blockchain] ❌ Failed to record ${type}: ${res.status} ${text}`);
    } else {
      console.log(`[blockchain] ✅ ${type} recorded at ${getChainUrl()}`);
    }
  } catch (err) {
    console.error(`[blockchain] ❌ ${type} unreachable at ${getChainUrl()}:`, err instanceof Error ? err.message : err);
  }
}

export const blockchain = {
  postCreated: (postId: string, authorId: string, title: string, hashtags?: string[]) =>
    record('POST_CREATED', { postId, authorId, title, hashtags }),

  draftCreated: (draftId: string, authorId: string, title: string) =>
    record('DRAFT_CREATED', { draftId, authorId, title }),

  primerCreated: (primerId: string, authorId: string, title: string) =>
    record('PRIMER_CREATED', { primerId, authorId, title }),

  propositionCreated: (propositionId: string, authorId: string, title: string) =>
    record('PROPOSITION_CREATED', { propositionId, authorId, title }),

  comment: (commentId: string, authorId: string, targetId: string, targetType: string, parentId?: string) =>
    record('COMMENT', { commentId, authorId, targetId, targetType, parentId }),

  yay: (userId: string, targetId: string, targetType: string) =>
    record('YAY', { userId, targetId, targetType }),

  nay: (userId: string, targetId: string, targetType: string) =>
    record('NAY', { userId, targetId, targetType }),

  vote: (userId: string, propositionId: string, optionId: string, optionText?: string) =>
    record('VOTE', { userId, propositionId, optionId, choice: optionText ?? optionId }),

  snapshot: (counts: Record<string, number>) =>
    record('SNAPSHOT', { ...counts, snapshotAt: new Date().toISOString() }),
};
