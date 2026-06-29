/**
 * Blockchain client — fires-and-forgets events to the tamper-evident audit node.
 * The node runs on port 4444 (outside this app).  All failures are silent so
 * that a down audit node never breaks the main app.
 *
 * Community-originated items include communityId and communityName so they are
 * traceable and searchable on the chain.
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
  | 'IDENTITY_INTERACTIONS_LOCKED'
  | 'IDENTITY_INTERACTIONS_UNLOCKED'
  | 'UZ_LOGON'
  | 'UZ_LOGOFF'
  | 'ACCOUNT_RESET_DELETED'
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

type Community = { id: string; name: string } | undefined;

function withCommunity(data: Record<string, unknown>, community: Community): Record<string, unknown> {
  if (!community) return data;
  return { ...data, communityId: community.id, communityName: community.name };
}

export const blockchain = {
  postCreated: (postId: string, authorId: string, title: string, hashtags?: string[], community?: Community) =>
    record('POST_CREATED', withCommunity({ postId, authorId, title, hashtags }, community)),

  draftCreated: (draftId: string, authorId: string, title: string, community?: Community) =>
    record('DRAFT_CREATED', withCommunity({ draftId, authorId, title }, community)),

  primerCreated: (primerId: string, authorId: string, title: string, community?: Community) =>
    record('PRIMER_CREATED', withCommunity({ primerId, authorId, title }, community)),

  propositionCreated: (propositionId: string, authorId: string, title: string, community?: Community) =>
    record('PROPOSITION_CREATED', withCommunity({ propositionId, authorId, title }, community)),

  comment: (commentId: string, authorId: string, targetId: string, targetType: string, parentId?: string, community?: Community) =>
    record('COMMENT', withCommunity({ commentId, authorId, targetId, targetType, parentId }, community)),

  yay: (userId: string, targetId: string, targetType: string, community?: Community) =>
    record('YAY', withCommunity({ userId, targetId, targetType }, community)),

  nay: (userId: string, targetId: string, targetType: string, community?: Community) =>
    record('NAY', withCommunity({ userId, targetId, targetType }, community)),

  vote: (userId: string, propositionId: string, optionId: string, optionText?: string) =>
    record('VOTE', { userId, propositionId, optionId, choice: optionText ?? optionId }),

  identityInteractionsLocked: (
    userId: string,
    status: string,
    reason: string,
    options: { caseId?: string; actorId?: string; effectiveAt?: string } = {}
  ) =>
    record('IDENTITY_INTERACTIONS_LOCKED', {
      userId,
      status,
      reason,
      caseId: options.caseId,
      actorId: options.actorId,
      effectiveAt: options.effectiveAt ?? new Date().toISOString(),
    }),

  identityInteractionsUnlocked: (
    userId: string,
    status: string,
    reason: string,
    options: { caseId?: string; actorId?: string; effectiveAt?: string } = {}
  ) =>
    record('IDENTITY_INTERACTIONS_UNLOCKED', {
      userId,
      status,
      reason,
      caseId: options.caseId,
      actorId: options.actorId,
      effectiveAt: options.effectiveAt ?? new Date().toISOString(),
    }),

  userLoggedOn: (input: { userId: string; identityId?: string | null; method: string; sessionId?: string; occurredAt?: string }) =>
    record('UZ_LOGON', {
      userId: input.userId,
      identityId: input.identityId ?? null,
      method: input.method,
      sessionId: input.sessionId,
      signedInAt: input.occurredAt ?? new Date().toISOString(),
    }),

  userLoggedOff: (input: { userId: string; identityId?: string | null; method: string; sessionId?: string; occurredAt?: string }) =>
    record('UZ_LOGOFF', {
      userId: input.userId,
      identityId: input.identityId ?? null,
      method: input.method,
      sessionId: input.sessionId,
      signedOutAt: input.occurredAt ?? new Date().toISOString(),
    }),

  zkidSignInVerified: (userId: string, identityId: string, method: string) =>
    record('UZ_LOGON', {
      userId,
      identityId,
      method,
      signedInAt: new Date().toISOString(),
    }),

  zkidSignOutVerified: (userId: string, identityId: string | null, method: string) =>
    record('UZ_LOGOFF', {
      userId,
      identityId,
      method,
      signedOutAt: new Date().toISOString(),
    }),

  accountResetDeleted: (input: {
    userId: string;
    emailHash?: string;
    usernameHash?: string;
    mode: 'CLERK_RESET_DELETE' | 'USER_SELF_DELETE';
    actorId?: string;
    reason?: string;
    interactionCounts?: Record<string, number>;
    deletedAt?: string;
  }) =>
    record('ACCOUNT_RESET_DELETED', {
      userId: input.userId,
      emailHash: input.emailHash,
      usernameHash: input.usernameHash,
      mode: input.mode,
      actorId: input.actorId,
      reason: input.reason,
      interactionCounts: input.interactionCounts,
      deletedAt: input.deletedAt ?? new Date().toISOString(),
    }),

  snapshot: (counts: Record<string, number>) =>
    record('SNAPSHOT', { ...counts, snapshotAt: new Date().toISOString() }),
};
