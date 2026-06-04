# Staging Access Portal

Goal: let Mario open a temporary Codex SSH access window for the staging app on
the VPS without granting root or production access.

The portal is intentionally narrow:

- It toggles Codex's public SSH key in a staging user's `authorized_keys`.
- It does not restrict commands inside the staging workspace.
- The boundary is the Linux user and its permissions.
- Closing the portal, or expiry, removes the key.

## Target URLs

```text
https://staging-control.iswi.co.za
```

The existing staging services remain:

```text
https://staging.iswi.co.za
https://api-staging.iswi.co.za
https://chain-staging.iswi.co.za
```

## VPS Setup

Create the staging shell user:

```bash
adduser --disabled-password --gecos "" iswi-staging-agent
mkdir -p /home/iswi-staging-agent/.ssh
touch /home/iswi-staging-agent/.ssh/authorized_keys
chown -R iswi-staging-agent:iswi-staging-agent /home/iswi-staging-agent/.ssh
chmod 700 /home/iswi-staging-agent/.ssh
chmod 600 /home/iswi-staging-agent/.ssh/authorized_keys
```

Give the user staging workspace access:

```bash
chown -R iswi-staging-agent:iswi-staging-agent /var/www/iswi-staging/iswi-mobile-lab
```

Production paths should not be owned by this user.

## Move Staging PM2 Ownership

The portal user must own the staging runtime too; otherwise Codex can edit files
but cannot restart root-owned PM2 services.

After pulling this repo on the VPS, run once as root:

```bash
cd /var/www/iswi-staging/iswi-mobile-lab
bash scripts/adopt-staging-services.sh
```

This stops only root-owned `iswi-staging-*` PM2 processes and starts the same
staging processes under `iswi-staging-agent`. Production process names are not
touched.

## Portal Environment

Create:

```bash
nano /var/www/iswi-staging/iswi-mobile-lab/staging-access-portal/.env
```

Example:

```env
PORTAL_HOST=127.0.0.1
PORTAL_PORT=3210
PORTAL_TITLE=Iswi Staging Access
PORTAL_PASSWORD_HASH=ITERATIONS:SALT:HASH
PORTAL_SESSION_SECRET=change-this-long-random-secret
CODEX_PUBLIC_KEY=ssh-ed25519 REPLACE_WITH_CODEX_PUBLIC_KEY codex-iswi-staging
TARGET_AUTHORIZED_KEYS=/home/iswi-staging-agent/.ssh/authorized_keys
PORTAL_STATE_PATH=/var/lib/iswi-staging-access/access.json
ACCESS_TTL_MINUTES=60
```

Generate the password hash on the VPS:

```bash
cd /var/www/iswi-staging/iswi-mobile-lab/staging-access-portal
node -e "const crypto=require('crypto');const p=process.argv[1];const salt=crypto.randomBytes(16).toString('base64url');const i=210000;const h=crypto.pbkdf2Sync(p,salt,i,32,'sha256').toString('base64url');console.log(`${i}:${salt}:${h}`)" "PORTAL_PASSWORD_HERE"
```

Generate a session secret:

```bash
openssl rand -base64 48
```

## Start With PM2

```bash
cd /var/www/iswi-staging/iswi-mobile-lab/staging-access-portal
pm2 start server.mjs --name iswi-staging-access-portal
pm2 save
```

## Nginx

Add a DNS record in Cloudflare:

```text
staging-control.iswi.co.za -> 162.212.158.120
```

Use a 443 Nginx block:

```nginx
server {
    listen 80;
    server_name staging-control.iswi.co.za;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name staging-control.iswi.co.za;

    ssl_certificate /etc/letsencrypt/live/home.iswi.co.za/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/home.iswi.co.za/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3210;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

Then:

```bash
nginx -t
systemctl reload nginx
```

## How Access Works

When Mario opens the portal, the portal writes a marked block to:

```text
/home/iswi-staging-agent/.ssh/authorized_keys
```

When Mario closes access, or the timer expires, the block is removed.

Codex then connects as:

```bash
ssh iswi-staging-agent@162.212.158.120
```

That shell is free to edit and break staging, but it is not root and should not
own production.
