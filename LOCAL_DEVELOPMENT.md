# Local Development

This setup keeps the database and audit blockchain local while allowing phones and other devices on the same network to test the app.

## Local Services

Start local infrastructure:

```powershell
docker compose -f docker-compose.local.yml up -d postgres redis blockchain
```

If Docker is not installed, run equivalent local services instead:

- Postgres listening on `localhost:5433` with database `iswi_db`, user `iswi_user`, password `iswi_dev_password`.
- Redis listening on `localhost:6379`, or keep `REDIS_DISABLED=true`.
- Blockchain from this repo:

```powershell
cd blockchain-node
$env:HOST="0.0.0.0"
$env:BLOCKCHAIN_PORT="4445"
$env:API_URL="http://localhost:3001/api/v1"
npm run dev
```

Local ports:

- Postgres: `localhost:5433`
- Redis: `localhost:6379`
- Blockchain node: `http://localhost:4445`
- Backend API: `http://localhost:3001/api/v1`
- Frontend: `http://localhost:3000`

## Backend Env

Use the values in [backend/.env.local.example](backend/.env.local.example) for local development.

Important values:

```env
HOST=0.0.0.0
DATABASE_URL=postgresql://iswi_user:iswi_dev_password@localhost:5433/iswi_db
BLOCKCHAIN_URL=http://localhost:4445
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Apply migrations after Postgres is running:

```powershell
cd backend
npm run db:migrate
npm run db:generate
```

## LAN Testing

Find your Windows LAN IP:

```powershell
.\scripts\local-dev-info.ps1
```

If your IP is `192.168.1.50`, phones on the same Wi-Fi should use:

- Frontend: `http://192.168.1.50:3000`
- Backend: `http://192.168.1.50:3001/api/v1`
- Blockchain: `http://192.168.1.50:4445`

Set frontend LAN values before starting Next:

```env
NEXT_PUBLIC_API_URL=http://192.168.1.50:3001/api/v1
NEXT_PUBLIC_SOCKET_URL=http://192.168.1.50:3001
NEXT_PUBLIC_BLOCKCHAIN_URL=http://192.168.1.50:4445
```

Start dev servers bound to the LAN:

```powershell
cd backend
npm run dev
```

```powershell
cd frontend
npm run dev -- -H 0.0.0.0
```

For the Capacitor mobile shell, set `CAPACITOR_SERVER_URL` before running `npx cap sync` or `npx cap run android`; see `MOBILE_SHELL_TESTING.md`.

## Cloning Production Data

Do not point local development at production services. Clone into the local Postgres and local blockchain data directory instead.

Recommended approach:

- database: restore a sanitized Postgres dump into `localhost:5433`.
- blockchain: copy a snapshot of `blockchain-node/data/chain.db` into the local `iswi-blockchain-data` volume or `blockchain-node/data/` when running outside Docker.
- secrets: keep production API keys out of local env files.

Example restore target:

```powershell
psql "postgresql://iswi_user:iswi_dev_password@localhost:5433/iswi_db" -f sanitized-iswi-db.sql
```
