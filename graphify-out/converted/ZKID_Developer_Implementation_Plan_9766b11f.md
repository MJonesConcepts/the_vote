<!-- converted from ZKID_Developer_Implementation_Plan.docx -->


DEVELOPER IMPLEMENTATION PLAN
Zero-Knowledge Identity System
Biometric Enrollment | Session Authentication | Layered Access Control



Purpose
This document provides a complete instructional framework for developers building the zero-knowledge identity and authentication layer for a decentralized, user-owned civic platform. It covers biometric enrollment, ZK proof architecture, session management, layered identity, and access control, along with best practices, warnings, and phased implementation guidance.



SECTION 1
# System Overview


This platform uses a three-layer zero-knowledge identity model. No biometric data, government ID images, or personally identifiable information is ever stored on any server or on-chain. The chain holds only cryptographic commitments and nullifiers that cannot be reversed to reveal identity.

## The Three Identity Layers



## Core Security Guarantees
- One person; one account. The nullifier enforces this on-chain.
- No central biometric database exists. The biometric never leaves the device.
- No operator can override identity records or eligibility rules.
- All governance decisions, including identity category changes, are on-chain and auditable.
- Session access is biometric-gated with a 15-minute inactivity timeout.

## What Is Never Stored


SECTION 2
# Enrollment Requirements


Enrollment is a one-time process that must be completed on a physical mobile device. It cannot be completed on a desktop browser, emulator, or any device without a working camera and biometric sensor.

## Device Requirements (Hard Enforcement)



## Supported Biometric Modalities



## Enrollment Flow

The following steps occur in strict sequence. Any failure at any step aborts enrollment and requires the user to restart.

- Device capability check. Verify camera, biometric sensor, OS version, and device attestation. Block if any check fails.
- Liveness check. User follows on-screen prompts (blink, turn head, smile). MediaPipe FaceMesh or ARKit processes this on-device. The purpose is to confirm a live human is present; this data is NOT used for identity; it is discarded after the liveness score passes.
- Government ID capture. User photographs their passport or national ID. On-device ML extracts the face from the ID photo. For NFC-chipped passports, the app reads the chip and generates a ZK proof over the ICAO CA signature. The ID photo is discarded immediately after face extraction.
- Face match. The face from the liveness check is compared against the face extracted from the ID. Both comparisons run on-device. If similarity score is below threshold, enrollment fails with a clear error.
- Biometric commitment generation. User presents fingerprint or iris to the sensor. The fuzzy extractor derives user_secret from the biometric. Commitment and nullifier are computed. The ZK proof is generated. The raw biometric and user_secret are discarded.
- Chain broadcast. The app sends { nullifier, commitment, zk_proof, nationality, region } to the chain. If the nullifier already exists on-chain, enrollment is rejected as a duplicate.
- Confirmation. User receives confirmation. No sensitive data is retained on device or server.

## Fuzzy Extractor Architecture

The fuzzy extractor is the core cryptographic primitive that makes biometric keys portable and device-independent. It resolves the fact that biometric scans are never identical between sessions.


enrollment:
raw_biometric_1  -->  feature_vector_1
(user_secret, error_correction_data) = fuzzy_extractor.generate(feature_vector_1)
store on-chain: error_correction_data  (public; safe to expose)
discard: raw_biometric_1, feature_vector_1, user_secret

authentication:
raw_biometric_2  -->  feature_vector_2
user_secret = fuzzy_extractor.reproduce(feature_vector_2, error_correction_data)
if within tolerance: same user_secret reproduced
if outside tolerance: fails cleanly; prompt re-scan



SECTION 3
# ZK Proof Architecture


Every identity claim in this system is backed by a zero-knowledge proof. No claim is accepted on trust alone. The chain verifies proofs; it does not verify identity.

## Required ZK Circuits


## Proof System Selection

Use Groth16 for circuits with fixed structure (enrollment, authentication). Use PLONK or UltraPLONK for circuits that may require upgrades without trusted setup repetition. All circuits must go through an independent security audit before mainnet deployment.


## Verification Stack

Node.js server-side verification using snarkjs. All verification keys are stored on-chain and governed by community vote. A circuit whose key is not on-chain is not a valid proof.

import { groth16 } from 'snarkjs';

const { proof, publicSignals } = incomingPayload;
const vKey = await loadVerificationKeyFromChain(circuitId);

const valid = await groth16.verify(vKey, publicSignals, proof);
// publicSignals[0]  =>  nullifier
// publicSignals[1]  =>  nationality (2-letter ISO code)
// publicSignals[2]  =>  region
// publicSignals[3]  =>  age_over_18 boolean
// publicSignals[4+] =>  selective disclosures


## On-Chain Identity Record Schema

{
nullifier:              '0x...',   // ZK derived; no link to real identity
error_correction_data:  '0x...',   // public helper data for fuzzy extractor
commitment:             '0x...',   // biometric commitment
enrollment_timestamp:   1234567890,

// Layer 1: cryptographic
nationality:            'ZA',       // ISO 3166-1 alpha-2
region:                 'Western Cape',
liveness_verified:      true,

// Layer 2: community vouching
community_memberships:  [
{
community:              'Cape Malay',
vouches:                ['0xnullifier1', '0xnullifier2', '0xnullifier3'],
verified_at:            1234567890,
vouching_threshold_met: true
}
],

// Layer 3: self-declared (voluntary)
racial_identity:        ['Coloured', 'Cape Malay'],
declaration_timestamp:  1234567890,
declaration_history:    []   // immutable; append-only
}


SECTION 4
# Authentication & Session Management


After enrollment, every session is initiated by a biometric scan. The scan regenerates the user secret via the fuzzy extractor, produces a ZK session proof, and exchanges it for a signed session token. The token governs all in-app access until it expires or is revoked.

## Session Authentication Flow

- User opens the app. The app checks for a valid, non-expired session token in secure storage.
- If no valid token exists, the app prompts for biometric input (fingerprint or iris).
- The device sensor captures the biometric. The fuzzy extractor re-derives user_secret using the stored error_correction_data fetched from chain.
- A ZK session proof is generated on-device: 'I hold the secret behind the commitment registered under this nullifier.'
- The app sends { nullifier, session_proof, timestamp } to the auth endpoint.
- The server verifies the ZK proof against the on-chain verification key. If valid, it issues a signed session token (JWT or equivalent) with a 15-minute inactivity window.
- The session token is stored in the device secure enclave or keychain. It is never stored in plain app storage or transmitted in URL parameters.
- Every API call includes the session token in the Authorization header. The server validates the token on each request.

## Inactivity Timeout: 15-Minute Rule

The session expires after 15 consecutive minutes of user inactivity. This is enforced at both the client and server levels.



## Session Token Structure

{
sub:          '0x[nullifier]',     // chain nullifier; no PII
iat:          1234567890,           // issued at (Unix timestamp)
last_active:  1234567890,           // updated on each API call
exp:          iat + 900,            // hard expiry: 15 minutes from issue
nationality:  'ZA',                 // from Layer 1 ZK proof
region:       'Western Cape',
layers:       { l1: true, l2: ['Cape Malay'], l3: ['Coloured', 'Cape Malay'] },
sig:          '[server signature]'  // HMAC-SHA256 or RS256
}


## Re-authentication Triggers
The following events must trigger immediate session invalidation and biometric re-authentication, regardless of remaining session time:

- 15 minutes of inactivity
- App moved to background for more than 2 minutes
- Device lock detected
- Network change (Wi-Fi to cellular or vice versa) on sensitive operations
- User-initiated logout
- Server-side token revocation (governance action or security event)
- Any failed biometric attempt after session is active


SECTION 5
# App Access Control


Once a user authenticates, their session token's layer claims determine what they can access. Access control is enforced at the API layer on every request. The client-side UI reflects available access but cannot grant it; the server is the authority.

## Layered Access Matrix


## Server-Side Enforcement Pattern

Every protected endpoint runs an eligibility check before processing the request. The check reads the session token's layer claims and validates them against the resource's required tags.

function checkEligibility(sessionToken, resource) {
const { nationality, region, layers } = sessionToken;
const { required_nationality, required_region,
required_community, required_identity } = resource.tags;

if (required_nationality && nationality !== required_nationality)
return { allowed: false, reason: 'nationality_mismatch' };

if (required_region && region !== required_region)
return { allowed: false, reason: 'region_mismatch' };

if (required_community && !layers.l2.includes(required_community))
return { allowed: false, reason: 'community_not_verified' };

if (required_identity && !layers.l3.includes(required_identity))
return { allowed: false, reason: 'identity_not_declared' };

return { allowed: true };
}


## Client-Side UX Guidance
The client should reflect the user's access level clearly and without stigma. Votes the user cannot access should be visible but marked as requiring additional identity layers, with a clear path to unlock them.

- Show all votes in the feed. Do not hide votes the user cannot yet access.
- Mark locked votes with a clear icon and a one-tap explanation of what is required to unlock.
- Never describe locked access as a failure or penalty; it is a feature the user has not yet opted into.
- Provide a direct path to begin vouching or self-declaration from within the locked vote screen.
- Racial / cultural votes must clearly state they are opt-in and that opting out has no effect on other access.


SECTION 6
# Community Vouching System


Community vouching is the mechanism by which users establish Layer 2 identity. It is a peer-attestation system; existing verified members of a community attest that a new claimant genuinely belongs to that community. Vouching is an on-chain act with reputational consequences.

## Vouching Rules


## Vouching Contract Logic

struct VouchRequest {
bytes32 claimant_nullifier;
bytes32 voucher_nullifier;
string  community;
uint256 timestamp;
bytes   signature;   // voucher signs the request
}

function submitVouch(VouchRequest calldata req) external {
require(isMember(req.voucher_nullifier, req.community), 'not a member');
require(isActive(req.voucher_nullifier, MIN_ACTIVE_DAYS), 'too new');
require(!hasVouched(req.voucher_nullifier, req.claimant_nullifier), 'duplicate');
vouches[req.claimant_nullifier][req.community].push(req.voucher_nullifier);
if (vouches[req.claimant_nullifier][req.community].length >= THRESHOLD)
grantMembership(req.claimant_nullifier, req.community);
}

## Self-Declared Identity (Layer 3)

Layer 3 is entirely voluntary. Users who wish to vote on racial or cultural issues must opt in by declaring their identity. Users who do not opt in face no restriction on any other feature.



SECTION 7
# Device Loss & Account Recovery


Because the biometric key is derived from the user's body and not stored on any device, a lost or broken device does not result in identity loss. The user simply re-enrolls on a new device. The recovery flow retires the old nullifier and registers a new one.

## Recovery Flow

- User opens the app on a new device and selects 'Recover existing account.'
- Full enrollment is repeated: liveness check, government ID capture, face match, biometric commitment generation. The same government ID and biometric will produce a different nullifier because user_secret is re-generated fresh.
- The new nullifier and commitment are broadcast with a recovery flag.
- Social recovery: the user must obtain confirmation from M of N previously designated trusted contacts. Contacts are identified by their own on-chain nullifiers. The threshold (e.g. 3 of 5) is set by the user at enrollment time.
- A time-delay window opens (e.g. 72 hours) during which the recovery can be challenged.
- If no challenge is raised and M of N confirmations are received, the old nullifier is retired and the new nullifier inherits the account's Layer 1 attributes.
- Community memberships (Layer 2) require re-vouching after recovery. Self-declared identity (Layer 3) is migrated but flagged for review.


## Recovery Security Parameters



SECTION 8
# Governance Architecture


The platform is owned by its usership. Governance over all identity system parameters is on-chain. No operator can unilaterally change eligibility rules, circuit verification keys, vouching thresholds, or identity categories.

## Governance Domains


## Circuit Upgrade Process

- Proposal submitted on-chain with: circuit description, audit report, new verification key, and migration plan.
- Community review window opens (minimum 14 days for critical circuits).
- Governance vote held. Supermajority required for biometric or enrollment circuits (66%+); simple majority for auxiliary circuits.
- If approved: new verification key registered on-chain. Old key marked deprecated with sunset date.
- During sunset period: both old and new proofs accepted.
- After sunset: old key revoked. Proofs against deprecated key rejected.



SECTION 9
# Technical Stack Reference


## Mobile Application


## Chain Layer


## Backend / Node


## ZK Toolchain



SECTION 10
# Phased Implementation Roadmap


## Phase 1 | Foundation
Core enrollment and authentication. No community features yet.

- Custom chain with nullifier registry and world state
- Mobile app: device capability checks and enforcement
- Liveness detection module (on-device, MediaPipe or ARKit)
- Government ID face extraction and match (on-device)
- Fuzzy biometric commitment circuit (Circom or Noir)
- Enrollment flow: liveness + ID + commitment + nullifier broadcast
- Session auth: biometric scan + ZK proof + chain verification
- 15-minute inactivity timeout (client and server)
- Session token structure with layer claims

## Phase 2 | Identity Depth
Government ID verification strengthened. Full passport ZK support.

- OpenPassport SDK integration for NFC chipped passports
- Passport CA ZK circuit: nationality and region selective disclosure
- Non-chipped ID fallback: face match only path with lower assurance flag
- Double enrollment prevention via on-chain nullifier check
- Device loss recovery flow with social recovery module
- Trusted contact designation at enrollment

## Phase 3 | Community Layer
Peer vouching system. Layer 2 identity unlocked.

- Vouching smart contract module
- Community membership registry on-chain
- Voucher reputation scoring system
- Vouching UI in mobile app
- Community-gated vote eligibility enforcement
- Bad vouching flagging and reputation degradation logic

## Phase 4 | Self-Declaration
Voluntary racial and cultural identity. Layer 3 identity unlocked.

- Voluntary racial and cultural identity declaration flow
- Layer 3 attestation storage on-chain with immutable history
- Declaration change governance flow and review window
- Identity category governance module
- Category proposal and voting system
- Identity-gated vote eligibility enforcement

## Phase 5 | Vote Eligibility Engine
Full eligibility matrix enforcement and governance over tagging.

- Issue tagging system with governance-approved tag taxonomy
- Eligibility contract reading all three identity layers
- Vote gating enforcement on-chain; no server-side bypass possible
- Governance over tagging rules and eligibility parameters
- Client UX for locked votes and unlock paths

## Phase 6 | Audit and Launch
Security audit, legal review, governance ratification, mainnet.

- Independent ZK circuit audit by Trail of Bits, Zellic, or Veridise
- Legal review of ZK commitment classification under GDPR, POPIA, and relevant jurisdictions
- Privacy policy reflecting the zero-knowledge architecture accurately
- Governance charter ratified by founding user community
- Penetration test of the full auth flow
- Biometric reader certification list published
- Mainnet launch with genesis governance parameters


SECTION 11
# Security Best Practices & Hard Rules


## Non-Negotiable Rules
The following rules have no exceptions. Any PR, architecture decision, or feature request that violates them must be rejected.

- No facial recognition. Not for enrollment, not for authentication, not for liveness beyond the one-time enrollment check. The liveness check at enrollment uses face movement detection, not face identity matching.
- No central biometric store. No raw biometric, no feature vector, no embedding is stored on any server. The only biometric-derived data on-chain is the fuzzy commitment and the error correction data.
- No device-bound secrets. The user_secret is derived from the biometric at each use. It is never stored anywhere.
- No silent session extension. Every session renewal requires a biometric re-authentication. There is no refresh token path.
- No PII in session tokens. The token subject is the on-chain nullifier. Name, document number, date of birth, and address are never included.
- No unaudited circuits in production. Every ZK circuit deployed to mainnet must have a published, independent security audit attached to its on-chain governance proposal.
- No operator override of eligibility. Eligibility rules are on-chain. No API endpoint accepts an operator-signed override of a user's layer claims.
- No free identity category changes. A user cannot change their Layer 3 declaration without a community review window and fresh vouching.

## Recommended Security Practices
- Use Android StrongBox and iOS Secure Enclave for all on-device cryptographic operations. Never use software-only key storage.
- Enforce certificate pinning on all API calls from the mobile app.
- Implement per-nullifier rate limiting on all proof submission and authentication endpoints.
- Log all proof verification failures with timestamp and nullifier to the immutable audit log.
- Run a canary nullifier set in production to detect replay attacks.
- Use mTLS between all chain nodes. Reject connections from nodes with unrecognized certificates.
- Implement proof freshness: include a chain block height in the session proof to prevent replay of old proofs.
- Conduct a bug bounty program focused on the ZK circuits and the enrollment flow before and after mainnet launch.

## Legal and Compliance Checkpoints
- GDPR Article 9 and equivalent: ZK commitments likely do not constitute biometric data under current interpretations in most jurisdictions, but this is unsettled law. Obtain written legal opinion per jurisdiction before launch.
- POPIA (South Africa): Special personal information provisions apply. Legal review required for the enrollment flow and the on-chain record schema.
- CCPA (California): Biometric information has specific obligations. Legal review required for US users.
- BIPA (Illinois): Among the strictest biometric privacy laws globally. If any Illinois residents will use the platform, dedicated BIPA compliance review is required.
- Privacy policy must accurately describe the zero-knowledge architecture and must not claim or imply that biometric data is 'deleted' in the traditional sense; the correct language is that it is never collected by the platform.



Core Guarantee
Your government ID proves you are real and where you are from. Your community vouches for who you are. Your identity is yours to declare or not. The chain verifies everything without storing anything. No one, including the people who built this, can see your biometrics, read your ID, or tell you what you are.

| Domain | Scope | Audience |
| --- | --- | --- |
| Identity | Enrollment, biometrics, ZK proofs | Backend & mobile engineers |
| Authentication | Session auth, inactivity timeout | Frontend & backend engineers |
| Access Control | Layer-gated permissions, voting | Full-stack engineers |
| Governance | Vouching, categories, recovery | Architects & leads |
| WARNING | Mobile-only enrollment is a hard requirement. Users must sign up on a physical mobile device with a working camera and biometric sensor (fingerprint or iris). No desktop or emulator enrollment path should exist. |
| --- | --- |
| Layer | Name | What It Proves |
| --- | --- | --- |
| 1 | Cryptographic (Mandatory) | Real person, unique, verified nationality and region |
| 2 | Community Vouching (Earned) | Membership in a specific community, attested by peers |
| 3 | Self-Declared (Voluntary) | Racial or cultural identity for identity-gated voting |
| NOTE | Layer 1 is required for all users. Layers 2 and 3 are optional and unlock additional voting categories. A user who completes only Layer 1 has full access to universal and jurisdiction-gated votes. |
| --- | --- |
| Data Type | Disposition |
| --- | --- |
| Liveness video | Discarded immediately after proof generation |
| Government ID photo | Discarded immediately after face match |
| Raw biometric scan | Discarded; only derived commitment stored |
| Face embeddings | Never stored; computed transiently on-device |
| Name, DOB, document number | Never extracted or stored |
| Full address | Never stored; only region/province extracted |
| Requirement | Enforcement Method |
| --- | --- |
| Physical mobile device | User-agent detection + device attestation (Play Integrity / DeviceCheck) |
| Working rear camera | Camera capability check at app launch |
| Biometric sensor (fingerprint or iris) | BiometricManager / LAContext availability check |
| Biometric enrolled on device | Prompt user to enroll if not configured |
| OS minimum version | Android 10+ / iOS 14+ for secure enclave and ML Kit support |
| WARNING | If any device requirement fails, enrollment must be blocked entirely. Do not offer a fallback path that bypasses biometric hardware. Display a clear error explaining what hardware is required and why. |
| --- | --- |
| Modality | Priority | Notes |
| --- | --- | --- |
| Fingerprint | Primary (required if iris unavailable) | Ubiquitous; ISO/IEC 19794-2 standard readers |
| Iris | Preferred where hardware exists | Higher assurance; Samsung Galaxy and dedicated kiosks |
| Face recognition | NOT SUPPORTED | Do not implement. Passive capture risk; racially biased error rates. |
| WARNING | Facial recognition is explicitly excluded from this system. It is capturable without user consent, has documented racial bias in error rates across all major tested systems, and is incompatible with the platform's equity principles. Any PR or library that introduces face-based authentication must be rejected. |
| --- | --- |
| Component | Description |
| --- | --- |
| Feature extraction | Raw biometric scan converted to a stable feature vector |
| Error correction data | Public helper data stored on-chain; reveals nothing about the biometric |
| Key derivation | user_secret derived from feature vector + error correction data |
| Tolerance threshold | Allows natural variance between scans of the same biometric |
| Irreversibility | Cannot reconstruct the biometric from the key or the error correction data |
| NOTE | Recommended implementations: IrisCodes with Reed-Solomon error correction for iris; MinutiaCodes or FingerCode with BCH error correction for fingerprint. Circom circuit implementations for ZK-provable fuzzy extraction are available in academic literature; use an audited implementation only. |
| --- | --- |
| Circuit | Purpose |
| --- | --- |
| Passport CA verification | Prove a government ID is authentic without revealing its contents |
| Fuzzy biometric commitment | Prove a biometric matches an enrollment without revealing the biometric |
| Nullifier derivation | Prove a nullifier is correctly derived from the user secret |
| Selective disclosure | Prove nationality, region, or age without revealing the full ID |
| Community vouching | Prove a vouching relationship without revealing voucher identity |
| Property | Groth16 vs PLONK |
| --- | --- |
| Proof size | Groth16 smaller (192 bytes vs ~500 bytes) |
| Verification speed | Groth16 faster on-chain |
| Trusted setup | Groth16 requires per-circuit ceremony; PLONK uses universal setup |
| Circuit upgrades | PLONK preferred; no new ceremony required |
| Recommendation | Groth16 for stable circuits; PLONK for governance-upgradeable circuits |
| WARNING | Never accept a proof against a verification key that is not registered on-chain. Never cache verification keys locally without a chain-state freshness check. A circuit upgrade without a corresponding on-chain key rotation is a critical security failure. |
| --- | --- |
| Layer | Implementation |
| --- | --- |
| Client-side | Activity monitor tracks touch, scroll, and navigation events. Timer resets on any activity. At 14 minutes, a soft warning is displayed. At 15 minutes, the local session token is deleted and the user is redirected to biometric re-auth. |
| Server-side | Session token contains an issued_at timestamp and a last_active timestamp. Every API call updates last_active server-side. If the gap between last_active and current time exceeds 900 seconds, the token is rejected with a 401. The client must re-authenticate. |
| Token refresh | No silent refresh. Every session extension requires biometric re-authentication. There is no 'remember me' or persistent login path. |
| Background state | When the app moves to background, the inactivity timer continues. The app does not pause the timer on backgrounding. |
| WARNING | Do not implement silent token refresh or persistent session cookies. The 15-minute timeout is a security requirement tied to biometric auth. Any PR that introduces background token renewal without biometric re-authentication must be rejected. |
| --- | --- |
| NOTE | The session token sub field is the on-chain nullifier, not a username or user ID. No PII is embedded in the token. If the token is intercepted, the attacker gains no identity information beyond the nullifier, which is already public on-chain. |
| --- | --- |
| Feature / Vote Type | Required Layers | Required Claims |
| --- | --- | --- |
| App access (all features) | L1 only | liveness_verified = true |
| Universal voting | L1 only | nullifier active, not revoked |
| National voting | L1 | nationality matches issue country |
| Regional / local voting | L1 | nationality + region matches issue tag |
| Community issue voting | L1 + L2 | community_memberships includes tagged community |
| Racial / cultural voting | L1 + L2 + L3 | racial_identity includes issue tag (opt-in only) |
| Vouching (giving attestations) | L1 + L2 | Active membership in the community being vouched |
| Governance proposals | L1 + L2 | Minimum reputation score threshold |
| Identity category proposals | L1 + L2 | Governance-level membership |
| NOTE | The reason code returned on denial should be informative enough for the client to show a meaningful message (e.g. 'This vote is open to Western Cape residents only') without revealing information about other users' eligibility. |
| --- | --- |
| Rule | Detail |
| --- | --- |
| Minimum vouches required | 3 vouches from verified community members to unlock membership |
| Voucher eligibility | Must have verified membership in the community being vouched; must have been active on-chain for minimum N days (governance-set) |
| Vouching is permanent | A vouch is recorded on-chain and cannot be silently retracted |
| Vouch retraction | Possible via governance process only; retraction is also on-chain and auditable |
| Voucher accountability | If a vouched user is later found to have misrepresented identity, all vouchers are flagged in the audit log |
| Reputation degradation | Repeated bad vouching reduces the voucher's community reputation score |
| No self-vouching | A user cannot vouch for themselves or for accounts provably controlled by the same person |
| Rule | Detail |
| --- | --- |
| Declaration is voluntary | No user is required to declare racial or cultural identity |
| Multiple identities allowed | A user may declare more than one identity (mixed heritage, diaspora) |
| Each identity requires vouching | L2 community vouching from that group is required per identity declared |
| Declaration is permanent on first set | The initial declaration is stored with a timestamp |
| Change requires review | Subsequent changes trigger a community review window and fresh vouching |
| History is immutable | All declaration changes are logged on-chain; nothing is silently erased |
| Category list is governed | Available categories are managed by on-chain governance, not the operator |
| WARNING | Social recovery trusted contacts must be designated at enrollment, not at recovery time. A user who has not designated contacts before losing their device will need to go through a governance-mediated recovery process, which has a longer time window and higher confirmation threshold. |
| --- | --- |
| Parameter | Recommended Value |
| --- | --- |
| Trusted contact minimum | 3 contacts designated at enrollment |
| Recovery confirmation threshold | 3 of 5 (or M of N as set by user, minimum 3 of 5) |
| Time-delay window | 72 hours minimum |
| Challenge mechanism | Any existing contact can raise a challenge; freezes recovery pending governance review |
| Maximum recovery attempts per year | 2; beyond this requires governance mediation |
| Domain | What Is Governed |
| --- | --- |
| ZK circuit upgrades | Community votes to accept new circuit versions and rotate verification keys |
| Identity categories | New racial and cultural categories proposed and voted in; deprecated categories frozen |
| Vouching thresholds | Minimum vouches required per community; minimum active days for vouchers |
| Eligibility rules | Which proof types gate which vote categories |
| Recovery policy | Social recovery thresholds; time-delay windows; governance mediation criteria |
| Slashing conditions | Definition of misrepresentation; reputation score penalties; nullifier revocation |
| Issue tagging | Who can propose and approve vote category tags |
| Reader certification | Which biometric reader hardware is approved for enrollment |
| WARNING | No circuit upgrade may be deployed without a published independent security audit. The audit report must be attached to the on-chain proposal. A PR that deploys a new circuit without an attached audit is a critical security violation. |
| --- | --- |
| Function | Technology | Notes |
| --- | --- | --- |
| Platform | React Native (iOS + Android) | Single codebase; required for biometric API access |
| Liveness detection | MediaPipe FaceMesh / Apple ARKit | On-device only; no cloud processing |
| ID face extraction | Google ML Kit / Apple Vision | On-device; extracted data discarded after match |
| Biometric capture | Android BiometricPrompt / iOS LAContext | System-level; app never sees raw biometric |
| NFC passport reading | OpenPassport SDK | Supports 60+ countries; open source |
| ZK proof generation | snarkjs (browser/RN) / Noir | Runs on-device; proof sent to chain |
| Secure key storage | Android StrongBox / iOS Secure Enclave | Error correction data only; never the secret |
| Session token storage | Android Keystore / iOS Keychain | Never AsyncStorage or plain local storage |
| Function | Technology |
| --- | --- |
| ZK proof verification | snarkjs Groth16 / PLONK verifier |
| Nullifier registry | Custom chain state; append-only; no deletion |
| Error correction data store | On-chain world state; associated to nullifier |
| Commitment storage | On-chain world state |
| Vouching registry | On-chain; permanently attributed to voucher nullifier |
| Governance module | On-chain proposal + voting system |
| Audit log | Immutable append-only event log |
| Function | Technology |
| --- | --- |
| Proof verification | snarkjs Node.js |
| Session token issuance | JWT (RS256); signing key in HSM or KMS |
| Key management | Self-hosted HashiCorp Vault or AWS KMS |
| Node transport security | mTLS between all chain nodes |
| Rate limiting | Per-nullifier rate limit on proof submission endpoints |
| Tool | Use |
| --- | --- |
| Circom | Circuit definition language |
| snarkjs | Proof generation and verification (Node.js and browser) |
| Noir (Aztec) | Alternative circuit DSL; better developer ergonomics |
| SnarkPack / Halo2 | Proof aggregation for high-throughput verification |
| OpenPassport | Passport NFC + ZK circuit library |