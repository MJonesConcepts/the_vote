# ZKID and Telecom Implementation Checklist

This checklist is ordered deliberately: finish the ZKID identity/auth foundation first, then implement telecom. Work each item with a test before moving on.

## Current Findings

- [x] Read `ZKID_Developer_Implementation_Plan.docx`.
- [x] Read `atvi.md`.
- [x] Audited the current auth shape: backend uses email/password, email verification, JWT access tokens, and refresh tokens.
- [x] Audited the current mobile shape: frontend is Next.js; Tauri packages exist, but no `frontend/src-tauri` project is present. `atvi.md` assumes Capacitor for telecom.
- [x] Research note: official platform guidance points to native mobile APIs for biometric/passkey/call behavior. Android uses `BiometricPrompt`, Credential Manager/passkeys, and Telecom `ConnectionService`; iOS uses `LAContext`, AuthenticationServices/passkeys, PushKit, and CallKit.

## Architecture Decision Gate

- [x] Choose and document the mobile shell:
  - Recommended default for this repo: Capacitor shell around the existing Next app, because `atvi.md` targets Capacitor and telecom needs native Android/iOS code.
  - ZKID-sensitive work must live in native modules/plugins, not ordinary WebView JavaScript.
  - Do not rely on desktop, browser-only, or emulator enrollment.
- [x] Create a mobile architecture decision record covering Capacitor vs React Native vs Tauri.
- [ ] Test: build a minimal Android and iOS shell that opens the existing app and can call one native plugin method.
  - [x] Capacitor Android/iOS shell projects scaffolded.
  - [x] Shell can load the existing Next app via `CAPACITOR_SERVER_URL`.
  - [x] Web runtime calls native `Device.getInfo()` through Capacitor and exposes `window.__iswiMobileShell`.
  - [x] Android build/install/run on physical device via Bitrise APK against trusted staging HTTPS.
  - [ ] iOS debug build/run on physical device with Xcode.

## ZKID Phase 1: Auth Model Preparation

- [x] Add ZKID domain model to Prisma:
  - `ZkidIdentity` keyed by on-chain nullifier.
  - `ZkidSession` or equivalent server-side inactivity state.
  - proof verification audit events.
  - user linkage strategy that does not put PII into session tokens.
- [x] Add backend feature flags:
  - `ZKID_ENABLED`
  - `ZKID_ENROLLMENT_REQUIRED`
  - `ZKID_ALLOW_PASSWORD_FALLBACK=false` for production.
- [x] Add ZKID route stubs:
  - `POST /api/v1/zkid/enrollment/challenge`
  - `POST /api/v1/zkid/enrollment/submit`
  - `POST /api/v1/zkid/session/challenge`
  - `POST /api/v1/zkid/session/verify`
  - `POST /api/v1/zkid/session/activity`
  - `POST /api/v1/zkid/logout`
- [x] Add local DB-backed ZKID service flow:
  - enrollment challenge issuance.
  - nullifier uniqueness enforcement.
  - identity creation with helper data only.
  - session challenge issuance.
  - 15-minute session token issuance/activity/logout.
  - audit event hashes without raw proof or biometric payload storage.
- [x] Test:
  - [x] validation smoke test for ZKID request schemas.
  - [x] DB migration applies cleanly against restored local clone.
  - [x] DB-backed ZKID local flow smoke test passes.
  - [x] backend build passes with password auth unchanged while `ZKID_ENABLED=false`.

## ZKID Phase 2: Mobile Enrollment Gate

- [ ] Add device capability checks in the mobile shell:
  - physical device attestation: Android Play Integrity, iOS DeviceCheck/App Attest.
  - camera availability.
  - biometric availability and enrollment.
  - minimum OS: Android 10+, iOS 14+.
- [x] Define the native bridge capability contract for Android/iOS.
- [x] Block enrollment on desktop/web when ZKID is enabled.
- [x] Implement Android native capability bridge for physical device, camera, and biometric readiness checks.
- [x] Implement Android Play Integrity attestation readiness check.
- [x] Add clear UX explaining why mobile hardware is required.
- [ ] Test:
  - physical Android pass.
  - physical iOS pass.
  - emulator blocked.
  - desktop browser blocked.
  - camera denied/missing blocked.
  - biometric unavailable/not enrolled blocked.

## ZKID Phase 3: On-Device Enrollment Flow

- [ ] Implement native liveness check as presence-only, not identity recognition.
- [ ] Implement government ID capture.
- [ ] Implement on-device ID face extraction and transient face match for enrollment only.
- [ ] Ensure liveness video, ID image, face embeddings, name, DOB, document number, and address are never sent to backend or stored.
- [ ] Add NFC passport path with OpenPassport or equivalent.
- [ ] Add lower-assurance non-chipped ID fallback only if product/legal approve it.
- [ ] Test:
  - all sensitive artifacts are discarded after enrollment attempt.
  - no sensitive artifacts appear in API payloads, logs, local storage, IndexedDB, or crash logs.
  - enrollment failure restarts cleanly.

## ZKID Phase 4: Biometric Commitment and Proofs

- [ ] Choose audited circuit/toolchain:
  - Circom/snarkjs or Noir for proof generation.
  - Groth16 for stable enrollment/session circuits.
  - PLONK/UltraPLONK only for upgradeable governance-sensitive circuits.
- [ ] Implement fuzzy extractor proof path for fingerprint/iris commitment.
- [ ] Store only public helper/error-correction data, commitment, nullifier, and approved Layer 1 claims.
- [x] Add backend placeholder proof boundary:
  - accepts proof-shaped payloads only for local plumbing tests.
  - records proof/public-signal hashes only.
  - marks audit status as `ACCEPTED_PLACEHOLDER`.
- [x] Add explicit fail-closed placeholder verifier gate with `ZKID_ALLOW_PLACEHOLDER_PROOFS`.
- [x] Add backend Groth16 verifier adapter using snarkjs and configured verification-key JSON artifacts.
- [ ] Add chain registry support for:
  - nullifier uniqueness.
  - commitment.
  - error correction/helper data.
  - verification key registry.
- [ ] Test:
  - duplicate nullifier is rejected.
  - proof against unregistered verification key is rejected.
  - replayed proof is rejected via timestamp/block-height freshness.
  - invalid proof logs an audit event without PII.

## ZKID Phase 5: Session Authentication

- [ ] Replace silent refresh-token sessions with biometric-gated ZK sessions when ZKID is enabled.
- [ ] Session token subject must be nullifier, not `User.id`, email, username, or any PII.
- [ ] Implement 15-minute inactivity timeout:
  - client activity monitor.
  - server-side last-active enforcement.
  - warning at 14 minutes.
  - re-auth at 15 minutes.
- [ ] Invalidate session on:
  - app backgrounded for more than 2 minutes.
  - device lock.
  - network change during sensitive operation.
  - failed biometric after active session.
  - logout or server revocation.
- [ ] Test:
  - token expires after 15 inactive minutes.
  - no silent renewal exists.
  - background/lock invalidates correctly.
  - ordinary API calls update server-side activity only when allowed.

## ZKID Phase 6: Layered Access Control

- [ ] Add server-side eligibility middleware using Layer 1/2/3 claims.
- [ ] Apply eligibility to voting/propositions before writes.
- [ ] Add locked-vote UX that explains required identity layer without hiding the vote.
- [ ] Implement Layer 2 vouching registry and UI.
- [ ] Implement voluntary Layer 3 declaration with immutable history and governance review for changes.
- [ ] Test:
  - client cannot bypass eligibility by calling APIs directly.
  - universal vote requires L1.
  - national/regional vote checks nationality/region.
  - community vote checks L2.
  - cultural/racial vote checks L2 + opt-in L3.

## ZKID Phase 7: Recovery, Audit, and Launch Gates

- [ ] Trusted contacts designation during enrollment.
- [ ] Recovery flow with full re-enrollment, M-of-N confirmations, and 72-hour challenge window.
- [ ] Legal review for POPIA, GDPR, CCPA, BIPA exposure.
- [ ] Independent audit of circuits and enrollment flow.
- [ ] Privacy policy update: biometric data is never collected by the platform.
- [ ] Test:
  - lost-device recovery retires old nullifier only after approvals/window.
  - Layer 2 requires re-vouching after recovery.
  - Layer 3 migration is flagged for review.

## Telecom Phase 1: Standalone Native Test App

- [x] Scaffold a standalone Android Telecom test app before modifying Iswi.
- [x] Include only:
  - FCM service.
  - `ConnectionService`.
  - self-managed `PhoneAccount`.
  - native `IncomingCallActivity`.
  - native `InCallActivity`.
- [x] Do not include Capacitor, WebView, LiveKit, or auth in this test app.
- [ ] Build/install the test app from Android Studio or Gradle.
- [ ] Test on Samsung Galaxy device:
  - incoming call while unlocked.
  - incoming call while locked.
  - answer while locked.
  - stay in native in-call UI.
  - launch main app only after unlock.

## Telecom Phase 2: Android Iswi Integration

- [ ] Port the proven native Telecom layer into the mobile shell.
- [ ] Incoming ringing must remain native-only.
- [ ] Do not initialize LiveKit/WebRTC during ringing.
- [ ] Use foreground service type `phoneCall`.
- [ ] Use `NotificationCompat.CallStyle` and full-screen intent.
- [ ] Add permissions:
  - `MANAGE_OWN_CALLS`
  - `FOREGROUND_SERVICE_PHONE_CALL`
  - `POST_NOTIFICATIONS`
  - `USE_FULL_SCREEN_INTENT`
- [ ] Test:
  - Samsung One UI lockscreen behavior.
  - Android 14/15 behavior.
  - denied notification permission path.
  - audio focus does not fail before answer.

## Telecom Phase 3: iOS CallKit Integration

- [ ] Add iOS native incoming call path with PushKit + CallKit.
- [ ] Report incoming VoIP pushes to CallKit immediately.
- [ ] Start LiveKit/WebRTC only after answer and permitted app state.
- [ ] Test:
  - app foreground call.
  - app background call.
  - locked-device call.
  - terminated/suspended app behavior.
  - APNs/PushKit token registration and rotation.

## Telecom Phase 4: LiveKit Bridge

- [ ] Bridge native Answer/Decline/End/Mute/Speaker events to the web app after the native call state is active.
- [ ] Add pending-answer state so LiveKit joins only after user accepts.
- [ ] Add call recovery if WebView starts after native answer.
- [ ] Test:
  - one-to-one audio call.
  - video call after unlock.
  - network interruption.
  - app killed and revived by call push.
  - native call ended before web joins.

## Final Release Gates

- [ ] Full frontend build passes.
- [ ] Backend tests pass.
- [ ] Mobile Android native ZKID bridge build passes on physical device.
- [ ] Mobile iOS debug build passes on physical device.
- [ ] ZKID legal/audit gates completed.
- [ ] Telecom lockscreen tests completed on Samsung and at least one non-Samsung Android.
- [ ] CallKit tests completed on a physical iPhone.
