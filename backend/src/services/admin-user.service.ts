import type { Prisma, PrismaClient } from "@prisma/client";
import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";

type TxClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

type Blocker = {
  key: string;
  label: string;
  count: (tx: TxClient, userId: string) => Promise<number>;
};

const userSelect = {
  id: true,
  email: true,
  username: true,
  role: true,
} satisfies Prisma.UserSelect;

const interactionBlockers: Blocker[] = [
  { key: "posts", label: "posts", count: (tx, userId) => tx.post.count({ where: { authorId: userId } }) },
  { key: "drafts", label: "drafts", count: (tx, userId) => tx.draft.count({ where: { authorId: userId } }) },
  { key: "primers", label: "primers", count: (tx, userId) => tx.primer.count({ where: { authorId: userId } }) },
  { key: "propositions", label: "propositions", count: (tx, userId) => tx.proposition.count({ where: { authorId: userId } }) },
  { key: "votes", label: "votes", count: (tx, userId) => tx.vote.count({ where: { userId } }) },
  { key: "comments", label: "comments", count: (tx, userId) => tx.comment.count({ where: { authorId: userId } }) },
  { key: "yays", label: "yays", count: (tx, userId) => tx.yay.count({ where: { userId } }) },
  { key: "nays", label: "nays", count: (tx, userId) => tx.nay.count({ where: { userId } }) },
  { key: "memos", label: "memos", count: (tx, userId) => tx.memo.count({ where: { senderId: userId } }) },
  { key: "channels", label: "channels", count: (tx, userId) => tx.channel.count({ where: { ownerId: userId } }) },
  { key: "videos", label: "videos", count: (tx, userId) => tx.video.count({ where: { uploaderId: userId } }) },
  { key: "playlists", label: "playlists", count: (tx, userId) => tx.playlist.count({ where: { ownerId: userId } }) },
  { key: "adPosts", label: "ad posts", count: (tx, userId) => tx.adPost.count({ where: { authorId: userId } }) },
  { key: "adPostEvents", label: "ad post events", count: (tx, userId) => tx.adPostEvent.count({ where: { userId } }) },
  { key: "reports", label: "reports", count: (tx, userId) => tx.report.count({ where: { reporterId: userId } }) },
  { key: "shares", label: "shares", count: (tx, userId) => tx.share.count({ where: { userId } }) },
  { key: "stories", label: "stories", count: (tx, userId) => tx.story.count({ where: { authorId: userId } }) },
  { key: "polls", label: "polls", count: (tx, userId) => tx.poll.count({ where: { authorId: userId } }) },
  { key: "pollResponses", label: "poll responses", count: (tx, userId) => tx.pollResponse.count({ where: { userId } }) },
  { key: "groupsCreated", label: "groups created", count: (tx, userId) => tx.group.count({ where: { creatorId: userId } }) },
  {
    key: "communitiesCreated",
    label: "communities created",
    count: (tx, userId) => tx.community.count({ where: { creatorId: userId } }),
  },
];

async function getInteractionCounts(tx: TxClient, userId: string) {
  const entries = await Promise.all(
    interactionBlockers.map(async (blocker) => [blocker.key, await blocker.count(tx, userId)] as const)
  );
  return Object.fromEntries(entries) as Record<string, number>;
}

function formatBlockers(counts: Record<string, number>) {
  return interactionBlockers
    .filter((blocker) => (counts[blocker.key] ?? 0) > 0)
    .map((blocker) => `${blocker.label}: ${counts[blocker.key]}`);
}

async function deleteDisposableUserData(tx: TxClient, userId: string) {
  const zkidIdentityIds = await tx.zkidIdentity
    .findMany({ where: { userId }, select: { id: true } })
    .then((rows) => rows.map((row) => row.id));

  if (zkidIdentityIds.length) {
    const zkidSessionIds = await tx.zkidSession
      .findMany({ where: { identityId: { in: zkidIdentityIds } }, select: { id: true } })
      .then((rows) => rows.map((row) => row.id));

    if (zkidSessionIds.length) {
      await tx.zkidProofAuditEvent.deleteMany({ where: { sessionId: { in: zkidSessionIds } } });
    }
    await tx.zkidProofAuditEvent.deleteMany({ where: { identityId: { in: zkidIdentityIds } } });
    await tx.zkidSession.deleteMany({ where: { identityId: { in: zkidIdentityIds } } });
    await tx.zkidIdentity.deleteMany({ where: { id: { in: zkidIdentityIds } } });
  }

  await tx.zkidProofAuditEvent.deleteMany({ where: { userId } });
  await tx.refreshToken.deleteMany({ where: { userId } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.emailVerificationToken.deleteMany({ where: { userId } });
  await tx.notification.deleteMany({ where: { OR: [{ receiverId: userId }, { senderId: userId }] } });
  await tx.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] } });
  await tx.associate.deleteMany({ where: { OR: [{ initiatorId: userId }, { receiverId: userId }] } });
  await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
  await tx.externalContact.deleteMany({ where: { ownerId: userId } });
  await tx.bookmark.deleteMany({ where: { userId } });
  await tx.storyView.deleteMany({ where: { userId } });
  await tx.groupMember.deleteMany({ where: { userId } });
  await tx.communityMember.deleteMany({ where: { userId } });
  await tx.channelSubscription.deleteMany({ where: { userId } });
  await tx.videoFavorite.deleteMany({ where: { userId } });
  await tx.videoYay.deleteMany({ where: { userId } });
  await tx.videoNay.deleteMany({ where: { userId } });
  await tx.channelYay.deleteMany({ where: { userId } });
  await tx.channelNay.deleteMany({ where: { userId } });
  await tx.mention.deleteMany({ where: { OR: [{ userId }, { mentionedUserId: userId }] } });
  await tx.community.updateMany({ where: { primerSuperuserId: userId }, data: { primerSuperuserId: null } });
  await tx.adPost.updateMany({ where: { approvedById: userId }, data: { approvedById: null } });
}

export class AdminUserService {
  async getDeletionReadiness(identifier: string) {
    const normalized = identifier.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { OR: [{ id: identifier }, { email: normalized }, { username: normalized }] },
      select: userSelect,
    });
    if (!user) throw new AppError("User not found", 404);

    const interactionCounts = await getInteractionCounts(prisma, user.id);
    const blockers = formatBlockers(interactionCounts);
    return {
      user,
      canDelete: user.role !== "SUPERUSER" && blockers.length === 0,
      blockers: user.role === "SUPERUSER" ? ["superuser accounts cannot be deleted"] : blockers,
      interactionCounts,
    };
  }

  async deleteReusableTestUser(identifier: string) {
    return prisma.$transaction(async (tx) => {
      const normalized = identifier.trim().toLowerCase();
      const user = await tx.user.findFirst({
        where: { OR: [{ id: identifier }, { email: normalized }, { username: normalized }] },
        select: userSelect,
      });
      if (!user) throw new AppError("User not found", 404);
      if (user.role === "SUPERUSER") throw new AppError("Superuser accounts cannot be deleted", 400);

      const interactionCounts = await getInteractionCounts(tx, user.id);
      const blockers = formatBlockers(interactionCounts);
      if (blockers.length) {
        throw new AppError(`User has interactions and cannot be reset/deleted: ${blockers.join(", ")}`, 409);
      }

      await deleteDisposableUserData(tx, user.id);
      await tx.user.delete({ where: { id: user.id } });

      return {
        deletedUser: user,
        deleted: true,
        reusableEmail: user.email,
        reusableUsername: user.username,
      };
    });
  }
}

export const adminUserService = new AdminUserService();
