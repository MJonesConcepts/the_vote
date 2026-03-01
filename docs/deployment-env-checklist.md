# Deployment Env Checklist

Use this checklist to keep local and VPS deployments isolated and predictable.

## Rules
- Never copy `.env` files between local and VPS directly.
- Commit code changes only. Keep secrets only on the target host.
- Validate env before restarting services.

## Backend Required Vars (VPS)
- `NODE_ENV=production`
- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `FRONTEND_URL`
- `ALLOWED_ORIGINS`
- `MATRIX_BASE_URL`
- `MATRIX_RTC_URL`
- `MATRIX_OPENID_BASE_URL`
- `MATRIX_USER_SECRET`
- `MATRIX_RTC_AUTH_MODE`
- `LIVEKIT_KEY`
- `LIVEKIT_SECRET`

## Frontend Required Vars (VPS)
- `NEXT_PUBLIC_API_URL`

## Safe Deploy Sequence
1. Pull latest code on VPS.
2. Run backend env check:
   - `bash backend/scripts/check-required-env.sh backend/.env.prod production`
3. Build and restart backend.
4. Build and restart frontend.
5. Smoke test:
   - login
   - memos list loads
   - memo send/receive is real-time
   - call starts and joins successfully

## Local Development
- Keep local secrets in `backend/.env` and `frontend/.env.local` only.
- Local fallback values are allowed, but do not promote them to VPS.
