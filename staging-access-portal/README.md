# Iswi Staging Access Portal

Small VPS-only portal for opening and closing temporary Codex SSH access to the
staging development workspace.

The portal does not limit commands inside staging. The boundary is the Linux
user and filesystem/service permissions: Codex gets a staging-only SSH user,
not root and not production access.

The app loads `.env` from this folder directly. Do not source the file with
Bash; values such as `PORTAL_TITLE` and `CODEX_PUBLIC_KEY` contain spaces.

## Required Environment

```bash
PORTAL_HOST=127.0.0.1
PORTAL_PORT=3210
PORTAL_PASSWORD_HASH=ITERATIONS:SALT:HASH
PORTAL_SESSION_SECRET=random-long-secret
CODEX_PUBLIC_KEY="ssh-ed25519 ..."
TARGET_AUTHORIZED_KEYS=/home/iswi-staging-agent/.ssh/authorized_keys
PORTAL_STATE_PATH=/var/lib/iswi-staging-access/access.json
ACCESS_TTL_MINUTES=240
```

Generate `PORTAL_PASSWORD_HASH`:

```bash
node -e "const crypto=require('crypto');const p=process.argv[1];const salt=crypto.randomBytes(16).toString('base64url');const i=210000;const h=crypto.pbkdf2Sync(p,salt,i,32,'sha256').toString('base64url');console.log(`${i}:${salt}:${h}`)" "change-this-password"
```

## VPS Setup Shape

1. Create a staging-only user.
2. Make the staging workspace editable by that user.
3. Configure the portal behind `staging-control.iswi.co.za`.
4. When you open access, the portal writes Codex's public key into the staging
   user's `authorized_keys`.
5. When you close access or the timer expires, the portal removes that key.

The staging user should own or be able to edit:

```text
/var/www/iswi-staging/iswi-mobile-lab
```

The production app should remain outside that user's permissions.
