#!/usr/bin/env bash
set -euo pipefail

APP_ROOT=${APP_ROOT:-/var/www/iswi-staging/iswi-mobile-lab}
AGENT_USER=${AGENT_USER:-iswi-staging-agent}

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this once as root. It moves staging PM2 services from root to ${AGENT_USER}." >&2
  exit 1
fi

chown -R "${AGENT_USER}:${AGENT_USER}" "${APP_ROOT}"

# Stop only staging processes from root's PM2. Production names stay untouched.
pm2 delete iswi-staging-frontend 2>/dev/null || true
pm2 delete iswi-staging-backend 2>/dev/null || true
pm2 delete iswi-staging-blockchain 2>/dev/null || true
pm2 delete iswi-staging-access-portal 2>/dev/null || true
pm2 save

sudo -H -u "${AGENT_USER}" bash -lc "
set -euo pipefail

cd '${APP_ROOT}/blockchain-node'
BLOCKCHAIN_PORT=4455 HOST=127.0.0.1 API_URL=http://127.0.0.1:3101/api/v1 pm2 start src/server.js --name iswi-staging-blockchain

cd '${APP_ROOT}/backend'
pm2 start dist/index.js --name iswi-staging-backend

cd '${APP_ROOT}/frontend'
PORT=3200 pm2 start npm --name iswi-staging-frontend -- start

cd '${APP_ROOT}/staging-access-portal'
pm2 start server.mjs --name iswi-staging-access-portal

pm2 save
"

su - "${AGENT_USER}" -c 'pm2 startup systemd -u iswi-staging-agent --hp /home/iswi-staging-agent' || true

sudo -H -u "${AGENT_USER}" bash -lc "pm2 list"
curl -sk https://127.0.0.1 -H 'Host: staging.iswi.co.za' | grep -i '<title' | head -1
curl -sk https://127.0.0.1/api/v1/zkid/status -H 'Host: api-staging.iswi.co.za'
curl -sk https://127.0.0.1/stats -H 'Host: chain-staging.iswi.co.za' | head -c 300
echo
curl -sk https://127.0.0.1/health -H 'Host: staging-control.iswi.co.za'
