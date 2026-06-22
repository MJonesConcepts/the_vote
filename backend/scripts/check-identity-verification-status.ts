import assert from "node:assert/strict";

import {
  canPassIdentityVerificationGate,
  canUseVoiceActions,
  isIdentityApproved,
} from "../src/services/identity-verification.service.js";

const approvedUser = {
  role: "USER",
  emailVerified: true,
  identityVerificationStatus: "APPROVED",
  identityVerifiedAt: new Date(),
};

const pendingUser = {
  role: "USER",
  emailVerified: true,
  identityVerificationStatus: "PENDING",
  identityVerifiedAt: null,
};

const unverifiedEmailUser = {
  role: "USER",
  emailVerified: false,
  identityVerificationStatus: "APPROVED",
  identityVerifiedAt: new Date(),
};

const superuser = {
  role: "SUPERUSER",
  emailVerified: false,
  identityVerificationStatus: "NOT_STARTED",
  identityVerifiedAt: null,
};

assert.equal(isIdentityApproved(approvedUser), true);
assert.equal(isIdentityApproved(pendingUser), false);
assert.equal(canUseVoiceActions(approvedUser), true);
assert.equal(canUseVoiceActions(pendingUser), false);
assert.equal(canUseVoiceActions(unverifiedEmailUser), false);
assert.equal(canUseVoiceActions(superuser), false);
assert.equal(canPassIdentityVerificationGate(superuser), true);
assert.equal(canPassIdentityVerificationGate(approvedUser), true);
assert.equal(canPassIdentityVerificationGate(pendingUser), false);

console.log("Identity verification status checks passed");
