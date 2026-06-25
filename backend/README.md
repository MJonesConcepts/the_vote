# Iswi Backend API

Backend API for Iswi-Linc: a social-civic platform with feeds, primers, propositions, voting, memos, notifications, identity verification, ZKID sessions, and audit-ledger integration.

## Current Architecture

- Runtime: Node.js 18+, Express, TypeScript.
- Database: PostgreSQL through Prisma. The authoritative datasource is `backend/prisma/schema.prisma`.
- Cache/realtime support: Redis through `ioredis`, optional in local development with `REDIS_DISABLED=true`.
- Realtime transport: Socket.IO.
- Audit ledger: `blockchain-node`, reached through `BLOCKCHAIN_URL`.
- Identity stack: manual identity verification foundation, passkey data models, and ZKID session/proof plumbing.

Older database-backend notes that do not match PostgreSQL are obsolete; update them before using them.

## Local Prerequisites

- Node.js 18+
- PostgreSQL 16, or the local Docker service from `docker-compose.local.yml`
- Redis 7, or `REDIS_DISABLED=true`
- Optional: local `blockchain-node` service for audit-ledger writes

## Quick Start

From the repository root, start local infrastructure:

```powershell
docker compose -f docker-compose.local.yml up -d postgres redis blockchain
```

Then start the backend:

```powershell
cd backend
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

Default local URLs:

- API: `http://localhost:3001/api/v1`
- Health: `http://localhost:3001/health`
- PostgreSQL: `localhost:5433`
- Redis: `localhost:6379`
- Blockchain node: `http://localhost:4445`

## Environment

Minimal local environment:

```env
HOST=0.0.0.0
PORT=3001
DATABASE_URL=postgresql://iswi_user:iswi_dev_password@localhost:5433/iswi_db
REDIS_URL=redis://localhost:6379
JWT_SECRET=local-dev-access-secret
JWT_REFRESH_SECRET=local-dev-refresh-secret
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
BLOCKCHAIN_URL=http://localhost:4445
```

Useful optional flags:

```env
REDIS_DISABLED=true
ZKID_ENABLED=false
ZKID_ENROLLMENT_REQUIRED=false
ZKID_ALLOW_PASSWORD_FALLBACK=true
ZKID_ALLOW_PLACEHOLDER_PROOFS=true
IDENTITY_VERIFICATION_MEDIA_ROOT=../local-dumps/identity-verification
```

Production must provide real `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `REDIS_URL`; `src/config/index.ts` rejects missing production-critical values.

## Scripts

```powershell
npm run dev
npm run build
npm start
npm run db:generate
npm run db:migrate
npm run db:push
npm run db:seed
npm run db:seed-users
npm run db:seed-zkid-test-users
npm run test:zkid
npm run test:zkid-flow
npm run test:zkid-login-chain
npm run test:admin-user-reset
npm run test:identity-verification
```

## Route Surface

All API routes are mounted under `/api/v1`.

Core routes:

```text
/auth
/auth/oauth
/users
/posts
/primers
/drafts
/propositions
/feed
/comments
/search
/notifications
/memos
/stories
/channels
/videos
/playlists
/communities
/adposts
/reports
/presence
```

Trust, identity, and infrastructure routes:

```text
/zkid
/identity-verification
/admin
/nodes
```

The root server also exposes:

```text
/health
/blockchain/*
```

## Primer To Proposition Flow

The current data model creates a new proposition from a primer and archives the primer. It does not mutate a primer into a proposition.

1. A user creates a primer.
2. Other users can yay or nay it.
3. When the primer reaches `PRIMER_YAY_THRESHOLD` yays:
   - a new proposition is created,
   - the primer is marked `ARCHIVED`,
   - the proposition receives a code such as `CP#0000001` or `MP#0000001`,
   - supporters are notified,
   - voting opens for the configured period.
4. Archived primers remain available by direct link and are hidden from normal active-primer feeds.

Some API response fields and Socket.IO events still use legacy names such as `converted` and `primer:converted` for frontend compatibility. In product and database terms, this means "primer created a proposition and was archived."

## Identity And ZKID Status

Implemented foundation:

- `IdentityVerificationCase`, `IdentityVerificationEvidence`, and `IdentityVerificationAuditEvent`
- private evidence upload metadata and controlled admin evidence access
- manual approve/reject/revoke service path
- user identity status and verified claim fields
- `WebAuthnCredential` and `WebAuthnChallenge` data models
- `ZkidIdentity`, `ZkidSession`, and `ZkidProofAuditEvent`
- Groth16 verifier adapter plus explicit placeholder-proof gate
- Android Play Integrity readiness plumbing for staging

Still in progress:

- full post-email-verification identity wizard
- passkey registration/authentication routes and UI
- voice-action lock middleware across all civic write actions
- production ZK proof/enrollment hardening
- malware scanning and retention cleanup for evidence
- physical-device iOS validation

See `../ZKID_IDENTITY_VERIFICATION_PLAN.md` and `../ZKID_TELECOM_IMPLEMENTATION_CHECKLIST.md` for the active checklist.

## WebSocket Events

Example connection:

```javascript
const socket = io('http://localhost:3001', {
  auth: { token: 'your-jwt-token' },
});
```

Common events include:

```text
memo:new
memo:read
vote:new
notification:new
primer:converted
user:online
```

## Security Baseline

- JWT access tokens plus refresh tokens
- bcrypt password hashing
- Helmet
- CORS allow-listing
- Express rate limiting
- Zod/express-validator request validation
- private identity evidence storage metadata
- audit events for ZKID and identity verification paths

## Troubleshooting

### Database connection

- Confirm PostgreSQL is running.
- Confirm `DATABASE_URL` points at PostgreSQL.
- For local Docker, use `postgresql://iswi_user:iswi_dev_password@localhost:5433/iswi_db`.

### Redis connection

- Confirm Redis is running at `REDIS_URL`, or set `REDIS_DISABLED=true` for local development paths that can tolerate no cache.

### Blockchain proxy

- Confirm `BLOCKCHAIN_URL` points at the local or staging chain service.
- The backend proxies `/blockchain/*` to this upstream.

### Port already in use

Set a different port:

```env
PORT=3002
```

## Test Credentials

After seeding:

```text
Email: mario@iswi.co.za
Password: Password123!
```

Additional seeded users commonly include `ghada@iswi.co.za`, `danny@iswi.co.za`, `tasha@iswi.co.za`, `eric@iswi.co.za`, and `amel@iswi.co.za`, depending on the seed script used.

## License

MIT (c) Iswi Team
