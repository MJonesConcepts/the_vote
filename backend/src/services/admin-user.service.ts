import crypto from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import prisma from "../config/database.js";
import { sendAccountSuspensionEmail } from "./email.service.js";
import { blockchain } from "./blockchain.service.js";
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

export const SUSPENSION_REASONS = [
  {
    key: "INAPPROPRIATE_LANGUAGE",
    label: "Inappropriate language or hate speech",
    emailMessage: "You have been accused of inappropriate language by another user, and after review we found merit to the accusation. Please contact admin so we can find a resolution that is agreeable to you, the other party, and the community.",
  },
  {
    key: "HARASSMENT_BULLYING",
    label: "Harassment or bullying",
    emailMessage: "Your account has been suspended because reviewed activity showed harassment, bullying, or targeted abuse toward another person. Please contact admin so we can review the concern and discuss a safe resolution.",
  },
  {
    key: "THREATS_VIOLENCE",
    label: "Threats, violence, or incitement",
    emailMessage: "Your account has been suspended because reviewed activity included threats, encouragement of violence, or content that could place others at risk. Please contact admin before the account can be restored.",
  },
  {
    key: "PRIVACY_DOXXING",
    label: "Privacy violation or doxxing",
    emailMessage: "Your account has been suspended because reviewed activity involved sharing, threatening to share, or encouraging the exposure of another person's private information. Please contact admin to resolve this issue.",
  },
  {
    key: "IMPERSONATION_DECEPTIVE_IDENTITY",
    label: "Impersonation or deceptive identity",
    emailMessage: "Your account has been suspended because reviewed activity suggested impersonation, deceptive identity use, or misrepresentation that could confuse or harm others. Please contact admin to verify the account details.",
  },
  {
    key: "SPAM_PLATFORM_MANIPULATION",
    label: "Spam or platform manipulation",
    emailMessage: "Your account has been suspended because reviewed activity suggested spam, artificial amplification, coordinated manipulation, or behavior that disrupts the community experience. Please contact admin if you believe this was an error.",
  },
  {
    key: "SCAMS_FRAUD",
    label: "Scams, fraud, or deceptive practices",
    emailMessage: "Your account has been suspended because reviewed activity suggested scams, fraud, or deceptive behavior intended to mislead or exploit others. Please contact admin to discuss the case.",
  },
  {
    key: "SECURITY_ABUSE",
    label: "Security abuse, phishing, or malware",
    emailMessage: "Your account has been suspended because reviewed activity suggested phishing, malware, credential abuse, or attempts to compromise accounts, devices, or systems. Please contact admin before further access can be considered.",
  },
  {
    key: "SEXUAL_EXPLOITATION",
    label: "Sexual exploitation or non-consensual intimate content",
    emailMessage: "Your account has been suspended because reviewed activity involved sexual exploitation, non-consensual intimate material, or sexual abuse concerns. Please contact admin immediately so this can be handled appropriately.",
  },
  {
    key: "MINOR_SAFETY",
    label: "Minor safety violation",
    emailMessage: "Your account has been suspended because reviewed activity raised a minor safety concern. Please contact admin immediately so the issue can be reviewed through the proper safety process.",
  },
  {
    key: "MISINFORMATION_CIVIC_HARM",
    label: "Harmful misinformation or civic manipulation",
    emailMessage: "Your account has been suspended because reviewed activity included misleading information that could create significant harm or interfere with civic participation. Please contact admin to review the issue.",
  },
  {
    key: "ILLEGAL_REGULATED_ACTIVITY",
    label: "Illegal or regulated activity",
    emailMessage: "Your account has been suspended because reviewed activity suggested illegal conduct or the promotion, sale, or facilitation of regulated goods or services. Please contact admin to discuss the matter.",
  },
  {
    key: "IP_COPYRIGHT_ABUSE",
    label: "Copyright, trademark, or intellectual property abuse",
    emailMessage: "Your account has been suspended because reviewed activity suggested repeated or serious intellectual property violations. Please contact admin if you have authorization or believe this was mistaken.",
  },
] as const;

export type SuspensionReasonKey = (typeof SUSPENSION_REASONS)[number]["key"] | "OTHER";

const OTHER_SUSPENSION_EMAIL = "Your account has been suspended after clerk review. Please contact admin so we can explain the issue and work toward a resolution that protects you and the community.";

function getSuspensionReason(key: string) {
  return SUSPENSION_REASONS.find((reason) => reason.key === key);
}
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

function auditFingerprint(value?: string | null) {
  if (!value) return undefined;
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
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

  async deleteReusableTestUser(identifier: string, options: { clerkId?: string } = {}) {
    const deletedAt = new Date().toISOString();
    const result = await prisma.$transaction(async (tx) => {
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
        interactionCounts,
      };
    });

    await blockchain.userLoggedOff({ userId: result.deletedUser.id, method: "clerk_reset_delete" });
    blockchain.accountResetDeleted({
      userId: result.deletedUser.id,
      emailHash: auditFingerprint(result.reusableEmail),
      usernameHash: auditFingerprint(result.reusableUsername),
      mode: "CLERK_RESET_DELETE",
      actorId: options.clerkId,
      reason: "disposable_test_user_reset",
      interactionCounts: result.interactionCounts,
      deletedAt,
    });

    return result;
  }

  async suspendUser(input: { identifier: string; reasonKey: string; otherReason?: string; clerkNote?: string; clerkId: string }) {
    const normalized = input.identifier.trim().toLowerCase();
    if (!normalized) throw new AppError("Email, username, or user ID is required", 400);

    const reason = getSuspensionReason(input.reasonKey);
    const reasonLabel = reason?.label || input.otherReason?.trim() || "Other";
    const emailMessage = reason?.emailMessage || input.otherReason?.trim() || OTHER_SUSPENSION_EMAIL;

    if (!reason && !input.otherReason?.trim()) {
      throw new AppError("Other suspension reason requires an explanation", 400);
    }

    const user = await prisma.user.findFirst({
      where: { OR: [{ id: input.identifier }, { email: normalized }, { username: normalized }] },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        suspendedAt: true,
      },
    });

    if (!user) throw new AppError("User not found", 404);
    if (user.role === "SUPERUSER") throw new AppError("Superuser accounts cannot be suspended", 400);
    if (user.suspendedAt) throw new AppError("User is already suspended", 409);

    await sendAccountSuspensionEmail(user.email, {
      displayName: user.displayName,
      reasonLabel,
      message: emailMessage,
      clerkNote: input.clerkNote,
    });

    const now = new Date();
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        suspendedAt: now,
        suspensionReason: input.reasonKey,
        suspensionExplanation: input.clerkNote?.trim() || reasonLabel,
        suspendedById: input.clerkId,
        suspensionEmailSentAt: now,
      },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        suspendedAt: true,
        suspensionReason: true,
        suspensionExplanation: true,
        suspensionEmailSentAt: true,
      },
    });

    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await blockchain.userLoggedOff({ userId: user.id, method: "account_suspended" });

    return { user: updated, reasonLabel, emailSent: true };
  }
}

export const adminUserService = new AdminUserService();
