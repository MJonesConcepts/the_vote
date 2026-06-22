# ZKID Identity Verification Plan

Status: active implementation checklist
Last updated: 2026-06-21

## Goal

Build an Iswi-Linc onboarding and access-control flow where a user can create an account with email/password, but cannot become an active civic voice until identity, age, region, and account authenticator setup are approved and bound to ZKID.

Target user flow:

1. User signs up with email/password.
2. User verifies email.
3. User enters ID verification.
4. User submits live selfie/video holding ID, clear ID image, and proof of address/region.
5. Superuser/admin manually reviews evidence.
6. If approved, user receives a continue/login email.
7. User creates an authenticator: passkey first, biometric/ZKID mobile unlock next, optional pattern only as lower-assurance fallback if approved.
8. User can browse while locked, but cannot post, vote, yay/nay, create drafts/primers/propositions, run node identity actions, or otherwise act as a voice until identity verification and ZKID unlock are satisfied.
9. Superuser remains exempt from identity/ZKID requirements but is not a voting voice.

## Research Summary

NIST SP 800-63A revision 4 defines identity proofing as a process with these outcomes: identity resolution, evidence validation, attribute validation, identity verification, identity enrollment, and fraud mitigation. It also describes a remote proofing flow where the system collects identity evidence, validates authenticity/accuracy, verifies that the applicant owns the evidence, sends proofing notification, then binds authenticators to the subscriber account.

NIST also emphasizes privacy-enhancing principles, data minimization, written proofing policies, audit records, retention schedules, protected channels, and confidentiality/integrity protections for collected PII and evidence.

Google passkey guidance confirms that users can create a passkey after signing in with an existing method, and that passkeys use device screen unlock such as biometric, PIN, or pattern while the biometric material remains on the user's device. WebAuthn/FIDO stores a public key server-side and verifies signatures later.

OWASP file upload guidance supports a defensive upload design: allow-list extensions and MIME types, validate signatures/content, rename files, limit file size, store files outside the webroot or through controlled handlers, restrict permissions, and scan for malware where possible.

OpenID Connect Identity Assurance is useful for future interoperability because it models verified identity claims, verification methods, evidence, and assurance metadata. We do not need to implement OIDC now, but our data model should keep compatible concepts.

Forum/community search did not turn up a single authoritative open-source app duplicating this exact Trust Wallet-style KYC plus passkey plus ZKID flow. The reliable implementation guidance came from NIST, W3C/FIDO/WebAuthn, Google passkey docs, OWASP upload security, and OpenID identity assurance specs. Community lessons from passkey adoption research point to one practical warning: passkeys are implemented inconsistently across sites, so Iswi-Linc should make the setup path explicit and not hide it behind vague login magic.

## Current Repo Fit

Existing pieces:

- `User` already has `emailVerified`, `region`, `nationality`, and `dateOfBirth` fields.
- `EmailVerificationToken` already supports email verification.
- `ZkidIdentity`, `ZkidSession`, and `ZkidProofAuditEvent` already exist.
- Staging currently reports `proofVerification: groth16`.
- Superuser is already exempt from ZKID login requirements in auth service.
- Superuser is now blocked from proposition voting and existing yay/nay blockers cover other voting-style interactions.
- Settings already has a superuser user reset area.

Missing pieces:

- Identity verification submission models.
- Secure document/video upload storage and review workflow.
- Admin review queue and decision audit trail.
- User account verification status separate from email verification.
- Interaction lock middleware that gates all voice actions until approved and unlocked.
- Passkey/WebAuthn credential models, challenge routes, and frontend setup flow.
- ZKID mobile identity vault binding after approval.
- Retention/deletion process for raw ID documents and videos.
- Operational policy text shown to users and admins.

## Architecture Decisions

- Manual verification ships first. AI assistance is future work and must not auto-approve users until we have evidence and review controls.
- Raw identity media is stored only for review and retention needs, not in ZKID tables.
- ZKID tables remain free of raw biometric, ID, address, or document data.
- Store verification results and minimum useful claims, not unnecessary raw facts.
- Prefer boolean/derived claims for authorization: `ageOver18`, `regionVerified`, `identityVerified`, not broad disclosure of full DOB/address everywhere.
- Passkey is preferred after approval. Biometric/ZKID unlock remains mandatory for mobile voice interactions once implemented.
- Pattern unlock, if added, is lower assurance and cannot replace verified identity plus ZKID for high-risk actions without explicit product approval.
- Superuser can administer and comment/reply, but is never a voting voice.
- User interaction lock/unlock transitions are recorded on-chain as tamper-evident security state, so any later vote/yay/nay block can be compared against the latest prior lock-state block for that user.

## Data Model Checklist

- [x] Add `identityVerificationStatus` to `User`: `NOT_STARTED`, `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`, `REVOKED`.
- [x] Add `identityVerifiedAt`, `identityRejectedAt`, `identityReviewRequiredAt` to `User`.
- [x] Add derived verified claims to `User` or a separate profile table: `ageVerified`, `ageOver18`, `regionVerified`, `verifiedRegion`, `verifiedNationality`.
- [x] Add `IdentityVerificationCase` model.
- [x] Add case fields: `userId`, `status`, `submittedAt`, `reviewedAt`, `reviewedById`, `decisionReason`, `riskFlags`, `expiresAt`.
- [x] Add `IdentityVerificationEvidence` model.
- [x] Add evidence fields: `caseId`, `type`, `storageKey`, `sha256`, `mimeType`, `sizeBytes`, `uploadedAt`, `retentionDeleteAt`, `scanStatus`.
- [x] Add evidence types: `ID_FRONT`, `ID_BACK`, `SELFIE_VIDEO_WITH_ID`, `ADDRESS_PROOF`, `OTHER`.
- [x] Add `IdentityVerificationAuditEvent` model.
- [x] Add audit event fields: `caseId`, `userId`, `actorId`, `eventType`, `metadata`, `ipHash`, `createdAt`.
- [x] Add `WebAuthnCredential` model.
- [x] Store credential id, user id, public key, counter, transports, device type, backed-up flag, created/last used times.
- [x] Add `WebAuthnChallenge` or reuse a short-lived challenge table with purpose and expiry.
- [x] Add indexes for user status, case status, submitted date, reviewer, and retention deletion date.

## Upload And Storage Checklist

- [x] Add environment variables for private verification media storage root/bucket.
- [x] Ensure raw identity media is not served from `frontend/public` or any public static path.
- [x] Add multer memory/disk limits specific to identity evidence.
- [x] Allow-list MIME types: JPEG, PNG, PDF for documents; MP4/WebM/MOV for selfie video if supported.
- [x] Validate extension and content signature, not just client MIME type.
- [x] Generate opaque server-side storage names.
- [x] Compute SHA-256 hash for every upload.
- [x] Enforce max file sizes and total case size.
- [x] Store evidence metadata in DB, not raw binaries.
- [ ] Add malware scanning hook/status before admin review can approve.
- [ ] Add private signed-view/download endpoint for superuser/admin only.
- [ ] Add retention cleanup job for rejected/approved old evidence.
- [ ] Add audit logs when evidence is uploaded, viewed, downloaded, approved, rejected, or deleted. Evidence upload and case submit audit events are implemented; admin view/download/decision/delete audit events remain.

## Backend API Checklist

- [x] `GET /identity-verification/status` for current user.
- [x] `POST /identity-verification/cases` to create or resume a case after email verification.
- [x] `POST /identity-verification/cases/:id/evidence` for uploads.
- [x] `POST /identity-verification/cases/:id/submit` to lock case for review.
- [x] `GET /admin/identity-verifications` for superuser queue.
- [x] `GET /admin/identity-verifications/:id` for case detail.
- [x] `GET /admin/identity-verifications/:id/evidence/:evidenceId` for controlled media access.
- [ ] `POST /admin/identity-verifications/:id/approve` to set verified claims and trigger setup email. Verified-claim update is implemented; setup email remains.
- [ ] `POST /admin/identity-verifications/:id/reject` with reason and retry instructions. Rejection API is implemented; user email/retry messaging remains.
- [x] `POST /admin/identity-verifications/:id/revoke` for later fraud/reverification.
- [ ] `POST /auth/continue-after-verification` or email magic link endpoint after admin approval.
- [ ] Passkey registration options route.
- [ ] Passkey registration verification route.
- [ ] Passkey authentication options route.
- [ ] Passkey authentication verification route.
- [ ] ZKID enrollment should require approved identity status unless superuser.

## Interaction Lock Checklist

- [ ] Define `canUseVoiceActions(user)` helper.
- [ ] Voice action requires: email verified, identity approved, active ZKID/passkey/biometric state, not locked/revoked.
- [ ] Superuser bypasses identity/ZKID lock for admin/commenting but remains blocked from vote/yay/nay voice actions.
- [ ] Add middleware for voice actions.
- [ ] Apply middleware to post/create, draft/create, primer/create, proposition/create/vote, yay/nay routes, share/repost, community governance voice actions, poll response, and node identity actions.
- [ ] Do not apply middleware to browse/read, login, logout, email verification, identity submission, settings, comment/reply if product policy keeps admin comments open.
- [ ] Add frontend locked-state banner and disabled controls.
- [ ] Add API error message: `Identity verification and ZKID unlock are required before interacting.`
- [x] Add chain block types for identity interaction lock/unlock transitions.
- [x] Add backend chain client helpers for `IDENTITY_INTERACTIONS_LOCKED` and `IDENTITY_INTERACTIONS_UNLOCKED`.
- [ ] Record `IDENTITY_INTERACTIONS_LOCKED` on signup/pending/rejection/revocation/expiry. Signup, email-verified identity-required, case-created, and case-submitted lock records are implemented; rejection/revocation/expiry remain.
- [ ] Record `IDENTITY_INTERACTIONS_UNLOCKED` only after identity approval plus required authenticator/ZKID unlock state.
- [ ] Add chain verification logic that flags vote/yay/nay records when the latest prior identity-state block for that user is locked.

## Frontend UX Checklist

- [ ] After email verification, redirect to identity verification wizard instead of immediate ZKID setup.
- [ ] Add identity verification wizard steps: consent, ID upload, selfie/video capture, address proof, submit.
- [ ] Add clear mobile capture UI for video holding ID.
- [ ] Add upload progress, retry, and file validation messages.
- [ ] Add pending review screen.
- [ ] Add rejected screen with admin reason and retry path.
- [ ] Add approved screen prompting passkey creation.
- [ ] Add passkey setup UI.
- [ ] Add mobile ZKID/biometric setup UI after passkey or as the next required step.
- [ ] Add settings tab: Identity Verification.
- [ ] Add settings tab: Passkeys and ZKID devices.
- [ ] Add admin review dashboard in Settings for superuser.
- [ ] Ensure mobile layout works without horizontal scroll.

## Manual Review Checklist

- [ ] Admin sees submitted user profile, claimed region/nationality/DOB, evidence list, and upload hashes.
- [x] Admin can view ID image, selfie/video, and proof of address in private viewer.
- [ ] Admin records checks: document legibility, document type, age, region/address, selfie/video match, liveness/manual confidence.
- [x] Admin must choose approve/reject and enter reason/notes.
- [x] Approval writes derived claims and case status.
- [ ] Approval sends continue/setup email.
- [ ] Rejection sends reason email and allows resubmission if permitted.
- [x] Every admin view and decision creates audit event.

## Passkey/ZKID Checklist

- [ ] Add `@simplewebauthn/server` to backend and `@simplewebauthn/browser` to frontend, or choose equivalent after dependency review.
- [ ] Configure relying party ID and origin for staging/live.
- [ ] Implement registration challenge generation.
- [ ] Implement browser passkey registration and server verification.
- [ ] Require user verification for passkey setup.
- [ ] Store public key credential data only.
- [ ] Implement passkey assertion verification for login/unlock.
- [ ] Connect successful passkey setup to approved identity status.
- [ ] Implement Android native ZKID vault after identity approval.
- [ ] Generate protected identity secret on-device.
- [ ] Bind commitment/nullifier to approved user identity.
- [ ] Require Play Integrity plus biometric-gated vault unlock for mobile ZKID session.
- [ ] Keep Groth16 verification in backend proof path.

## Privacy, Security, And Compliance Checklist

- [ ] Add user consent notice before collecting ID/address/video evidence.
- [ ] Explain what is mandatory, why it is collected, retention period, who reviews it, and how to request deletion/redress.
- [ ] Add admin proofing practice statement document.
- [ ] Add data retention policy for raw evidence and audit metadata.
- [ ] Encrypt evidence at rest if storage layer does not already provide it.
- [ ] Hash IP/user-agent/device telemetry where possible for audit/fraud controls.
- [ ] Add rate limits for submission and admin endpoints.
- [ ] Add CSRF/session protections where relevant.
- [ ] Add backup/restore handling for private evidence storage.
- [ ] Add breach impact review because ID media is high-risk PII.
- [ ] Do not use uploaded identity documents to train AI without explicit consent and a separate governance plan.

## Testing Checklist

- [ ] Unit test identity status transitions.
- [ ] Unit test upload validation and file rejection.
- [ ] Unit test approval/rejection/revocation.
- [ ] Unit test voice-action middleware.
- [ ] Integration test signup -> email verify -> identity pending -> upload -> submit -> approve -> passkey setup -> active.
- [ ] Integration test rejection and resubmission.
- [ ] Integration test superuser exemption and voting block.
- [ ] Integration test locked user cannot vote/post/yay/nay.
- [ ] Integration test on-chain lock state flags a forged vote inserted while user was locked.
- [ ] Integration test approved but not ZKID-unlocked user remains locked for voice actions.
- [ ] Staging manual test with reusable superuser reset flow.
- [ ] Android test on current and Android 10-era devices.
- [ ] Desktop passkey test with Windows Hello if supported.

## Rollout Checklist

- [ ] Implement behind feature flag: `IDENTITY_VERIFICATION_REQUIRED`.
- [ ] Keep staging-only first.
- [ ] Add admin-only reset/delete for verification cases during testing.
- [ ] Add seeded test users/cases for QA.
- [ ] Deploy DB migration to staging.
- [ ] Run staging migration checks.
- [ ] Test email flow without burning real addresses by using superuser reset and debug verification links on staging.
- [ ] After staging signoff, plan live migration with DB backup/rollback.

## Execution Order

### Phase 0 - Planning and guardrails

- [x] Research identity proofing, file upload security, passkeys, and identity assurance specs.
- [x] Map current Iswi-Linc auth/ZKID schema and routes.
- [x] Create this implementation checklist.
- [ ] Confirm policy choices: minimum age, accepted regions, accepted document types, raw evidence retention window.

### Phase 1 - Database foundation

- [x] Add identity verification case/evidence/audit/passkey models.
- [x] Add user verification status fields.
- [x] Generate Prisma migration.
- [x] Add server-side status helpers.
- [x] Add tests for status transitions.

### Phase 2 - Secure evidence upload

- [x] Implement private upload service.
- [x] Implement evidence upload routes.
- [x] Add storage validation and audit events.
- [ ] Add tests for allowed/rejected uploads.

### Phase 3 - Manual admin review

- [x] Implement admin queue APIs.
- [x] Implement approval/rejection/revocation service.
- [ ] Implement admin UI in settings.
- [ ] Add notification/email after decision.

### Phase 4 - User verification wizard

- [ ] Build frontend wizard after email verification.
- [ ] Add pending/rejected/approved states.
- [ ] Add settings status page.
- [ ] Add mobile-friendly capture/upload flow.

### Phase 5 - Passkey binding

- [ ] Add WebAuthn dependencies.
- [ ] Implement passkey register/authenticate routes.
- [ ] Implement frontend passkey setup.
- [ ] Store public credential safely.
- [ ] Require passkey setup after approval.

### Phase 6 - ZKID active identity unlock

- [ ] Implement Android vault methods for identity secret.
- [ ] Bind vault secret to backend ZKID commitment.
- [ ] Require mobile biometric unlock for ZKID session.
- [ ] Enforce locked/unlocked voice-action state.

### Phase 7 - AI-assisted review later

- [ ] Define consent and governance policy.
- [ ] Add OCR/extraction assist only.
- [ ] Add face/document match assist only.
- [ ] Keep human final decision until separately approved.
- [ ] Track false positives/negatives before any automation.

## References

- NIST SP 800-63A rev.4 Identity Proofing and Enrollment: https://pages.nist.gov/800-63-4/sp800-63a.html
- NIST SP 800-63B rev.4 Authentication and Authenticator Lifecycle: https://pages.nist.gov/800-63-4/sp800-63b.html
- W3C WebAuthn Level 3: https://www.w3.org/TR/webauthn-3/
- Google Passkeys overview and implementation guidance: https://developers.google.com/identity/passkeys
- Apple Passkeys overview: https://developer.apple.com/passkeys/
- SimpleWebAuthn docs: https://simplewebauthn.dev/docs/
- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OpenID Connect for Identity Assurance 1.0: https://openid.net/specs/openid-connect-4-identity-assurance-1_0.html
