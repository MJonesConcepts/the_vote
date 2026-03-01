# RUNBOOK

## Purpose
Quick reference for restoring and validating a known-good memos + calls setup.

## Known-Good State
- Calls and memos realtime work.
- Frontend call signaling is resilient to transient socket disconnects.
- LiveKit is running and reachable on `mrtc.thevote.mariosonline.site`.
- Matrix host is optional for direct LiveKit calling mode.

## Cloudflare DNS/Proxy (Safe Baseline)
- `thevote.mariosonline.site`: Proxied (orange)
- `api.thevote.mariosonline.site`: Proxied (orange)
- `mrtc.thevote.mariosonline.site`: DNS only (gray)
- `matrix.thevote.mariosonline.site`: DNS only (gray)

If calls break after proxy changes, revert only the changed record to DNS only and retest.

## Backend Env Requirements (Calls)
- `MATRIX_RTC_AUTH_MODE=livekit`
- `LIVEKIT_URL=wss://mrtc.thevote.mariosonline.site`
- `LIVEKIT_KEY=<real key, not placeholder>`
- `LIVEKIT_SECRET=<real secret>`

Do not leave default placeholder values for key/secret.

## Frontend Runtime Notes
- Memos/call socket uses Socket.IO and now waits for active connection before emitting:
  - `call:invite`
  - `call:accept`
  - `call:reject`
  - `call:end`
- This prevents silent event loss when reconnecting.

## Validation Checklist (Two Users)
1. Open memos for user A and user B.
2. Send memo A -> B and confirm it appears without refresh.
3. Start voice/video call from A.
4. Confirm invite appears immediately on B.
5. Accept on B and confirm both connect.
6. End call on either side and confirm peer sees ended state.

## If Calls Fail
1. Check call preflight endpoint:
   - `GET /api/v1/memos/call-preflight`
2. Verify backend env loaded by the running process (PM2/systemd env source).
3. Verify LiveKit service is active and TLS cert for `mrtc` is valid.
4. Recheck Cloudflare proxy state (`mrtc` should be DNS only during debugging).
5. Retest with two users after each single change.

## Change Control
- Change one layer at a time:
  1. App code
  2. Env
  3. Service config (Nginx/LiveKit)
  4. DNS/Cloudflare proxy
- Re-validate full call flow after each layer change.
