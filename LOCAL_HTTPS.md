# Local HTTPS Development

Telecom and mobile-device testing need a secure origin. Use a local certificate trusted by your PC and test phone, then run the frontend, backend, and blockchain over HTTPS.

## 1. Create Local Certs

Install `mkcert` once:

```powershell
winget install FiloSottile.mkcert
```

Generate certificates for localhost and the current physical LAN IP:

```powershell
cd D:\SSDOffload\Downloads\Iswi\iswi
.\scripts\new-local-https-cert.ps1
```

The files are created under ignored folder `dev-certs/`:

```text
dev-certs/local-dev.pem
dev-certs/local-dev-key.pem
```

If your LAN IP changes, rerun the script.

## 2. Trust The Cert On The Phone

The phone must trust the mkcert root CA. On Windows, find it with:

```powershell
mkcert -CAROOT
```

Copy `rootCA.pem` to the phone and install it as a trusted user certificate. Android may require enabling trust for apps in certificate settings. iOS requires installing the profile, then enabling full trust under certificate trust settings.

## 3. Print HTTPS Values

```powershell
cd D:\SSDOffload\Downloads\Iswi\iswi
.\scripts\local-https-info.ps1
```

Use the printed IP and certificate paths in the next commands.

## 4. Start Backend Over HTTPS

```powershell
cd D:\SSDOffload\Downloads\Iswi\iswi\backend
$env:SSL_CERT_PATH="D:\SSDOffload\Downloads\Iswi\iswi\dev-certs\local-dev.pem"
$env:SSL_KEY_PATH="D:\SSDOffload\Downloads\Iswi\iswi\dev-certs\local-dev-key.pem"
$env:NODE_EXTRA_CA_CERTS="$env:LOCALAPPDATA\mkcert\rootCA.pem"
$env:FRONTEND_URL="https://10.0.0.28:3000"
$env:ALLOWED_ORIGINS="https://10.0.0.28:3000,https://localhost:3000"
$env:BLOCKCHAIN_URL="https://10.0.0.28:4445"
npm run dev
```

## 5. Start Blockchain Over HTTPS

```powershell
cd D:\SSDOffload\Downloads\Iswi\iswi
docker compose -f docker-compose.local.yml up -d --force-recreate blockchain
```

Use the Docker blockchain for local development. It uses the restored `iswi-blockchain-data` volume. Running `npm run dev` inside `blockchain-node/` uses `blockchain-node/data/chain.db`, which may be an older or tiny local chain.

Verify the restored HTTPS chain:

```powershell
Invoke-WebRequest https://localhost:4445/verify -UseBasicParsing
Invoke-WebRequest https://localhost:4445/stats -UseBasicParsing
```

## 6. Start Frontend Over HTTPS

```powershell
cd D:\SSDOffload\Downloads\Iswi\iswi\frontend
$env:NEXT_PUBLIC_API_URL="https://10.0.0.28:3001/api/v1"
$env:NEXT_PUBLIC_SOCKET_URL="https://10.0.0.28:3001"
$env:NEXT_PUBLIC_BLOCKCHAIN_URL="https://10.0.0.28:4445"
npm run dev -- -H 0.0.0.0 --experimental-https --experimental-https-key ../dev-certs/local-dev-key.pem --experimental-https-cert ../dev-certs/local-dev.pem
```

Open from the phone:

```text
https://10.0.0.28:3000
```

## 7. Capacitor URL

For a Bitrise or local APK that opens the secure local app:

```text
CAPACITOR_SERVER_URL=https://10.0.0.28:3000
```

The phone must be able to reach that IP and trust the local CA.
