import config from "../config/index.js";
import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";

export const AUTH_ONBOARDING_SETTING_KEY = "auth.onboardingPolicy";

export const AUTH_ONBOARDING_MODES = [
  "LEGACY_EMAIL",
  "IDENTITY_REVIEW",
  "IDENTITY_REVIEW_ZKID",
] as const;

export type AuthOnboardingMode = (typeof AUTH_ONBOARDING_MODES)[number];

export type AuthOnboardingPolicy = {
  mode: AuthOnboardingMode;
  grandfatherExistingAuthorizedUsers: boolean;
  legacyAuthorizedBefore: string | null;
  updatedAt?: string;
};

type UserAuthGateState = {
  role?: string | null;
  emailVerified?: boolean | null;
  createdAt?: Date | string | null;
};

function isAuthOnboardingMode(value: unknown): value is AuthOnboardingMode {
  return typeof value === "string" && (AUTH_ONBOARDING_MODES as readonly string[]).includes(value);
}

function envFlag(name: string) {
  return (process.env[name] || "").trim().toLowerCase() === "true";
}

function defaultMode(): AuthOnboardingMode {
  const explicit = process.env.AUTH_ONBOARDING_MODE || process.env.ONBOARDING_AUTH_MODE;
  if (isAuthOnboardingMode(explicit)) return explicit;

  const profile = `${process.env.APP_PROFILE || ""} ${process.env.APP_SUITE || ""}`.toLowerCase();
  if (profile.includes("the_vote") || profile.includes("the-vote")) return "LEGACY_EMAIL";

  const frontendUrl = config.frontendUrl.toLowerCase();
  if (frontendUrl.includes("staging")) return "IDENTITY_REVIEW";

  return config.nodeEnv === "production" ? "LEGACY_EMAIL" : "IDENTITY_REVIEW";
}

function defaultPolicy(): AuthOnboardingPolicy {
  const before = process.env.AUTH_LEGACY_AUTHORIZED_BEFORE || null;
  return {
    mode: defaultMode(),
    grandfatherExistingAuthorizedUsers: envFlag("AUTH_GRANDFATHER_EXISTING_USERS"),
    legacyAuthorizedBefore: before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null,
  };
}

function normalizePolicy(value: unknown): AuthOnboardingPolicy {
  const fallback = defaultPolicy();
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Record<string, unknown>;
  const mode = isAuthOnboardingMode(raw.mode) ? raw.mode : fallback.mode;
  const before = typeof raw.legacyAuthorizedBefore === "string" && !Number.isNaN(Date.parse(raw.legacyAuthorizedBefore))
    ? new Date(raw.legacyAuthorizedBefore).toISOString()
    : null;

  return {
    mode,
    grandfatherExistingAuthorizedUsers: typeof raw.grandfatherExistingAuthorizedUsers === "boolean"
      ? raw.grandfatherExistingAuthorizedUsers
      : fallback.grandfatherExistingAuthorizedUsers,
    legacyAuthorizedBefore: before,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  };
}

let policyCache: { value: AuthOnboardingPolicy; loadedAt: number } | null = null;
const CACHE_TTL_MS = 5000;

export async function getAuthOnboardingPolicy(): Promise<AuthOnboardingPolicy> {
  if (policyCache && Date.now() - policyCache.loadedAt < CACHE_TTL_MS) return policyCache.value;

  const row = await prisma.appSetting.findUnique({ where: { key: AUTH_ONBOARDING_SETTING_KEY } }).catch(() => null);
  const policy = normalizePolicy(row?.value);
  policyCache = { value: policy, loadedAt: Date.now() };
  return policy;
}

export async function setAuthOnboardingPolicy(input: Partial<AuthOnboardingPolicy>) {
  const current = await getAuthOnboardingPolicy();
  const next = normalizePolicy({
    ...current,
    ...input,
    updatedAt: new Date().toISOString(),
  });

  if (!isAuthOnboardingMode(next.mode)) throw new AppError("Invalid onboarding mode", 400);

  const row = await prisma.appSetting.upsert({
    where: { key: AUTH_ONBOARDING_SETTING_KEY },
    create: { key: AUTH_ONBOARDING_SETTING_KEY, value: next },
    update: { value: next },
  });
  policyCache = { value: normalizePolicy(row.value), loadedAt: Date.now() };
  return policyCache.value;
}

export function requiresIdentityReview(policy: AuthOnboardingPolicy) {
  return policy.mode !== "LEGACY_EMAIL";
}

export function requiresZkid(policy: AuthOnboardingPolicy) {
  return policy.mode === "IDENTITY_REVIEW_ZKID";
}

export function isLegacyAuthorizedUser(user: UserAuthGateState, policy: AuthOnboardingPolicy) {
  if (user.role === "SUPERUSER") return true;
  if (!user.emailVerified) return false;
  if (policy.mode === "LEGACY_EMAIL") return true;
  if (!policy.grandfatherExistingAuthorizedUsers) return false;
  if (!policy.legacyAuthorizedBefore) return true;
  if (!user.createdAt) return false;
  return new Date(user.createdAt).getTime() <= new Date(policy.legacyAuthorizedBefore).getTime();
}

export function describeAuthOnboardingPolicy(policy: AuthOnboardingPolicy) {
  return {
    ...policy,
    requiresIdentityReview: requiresIdentityReview(policy),
    requiresZkid: requiresZkid(policy),
  };
}