$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot "backend"
$certPath = Join-Path $repoRoot "dev-certs\local-dev.pem"
$keyPath = Join-Path $repoRoot "dev-certs\local-dev-key.pem"
$caPath = Join-Path $env:LOCALAPPDATA "mkcert\rootCA.pem"

if (-not (Test-Path -LiteralPath $certPath)) {
  throw "Missing HTTPS cert: $certPath. Run scripts\new-local-https-cert.ps1 first."
}

if (-not (Test-Path -LiteralPath $keyPath)) {
  throw "Missing HTTPS key: $keyPath. Run scripts\new-local-https-cert.ps1 first."
}

if (-not (Test-Path -LiteralPath $caPath)) {
  throw "Missing mkcert root CA: $caPath. Run mkcert -install first."
}

$env:SSL_CERT_PATH = $certPath
$env:SSL_KEY_PATH = $keyPath
$env:NODE_EXTRA_CA_CERTS = $caPath
$env:BLOCKCHAIN_URL = "https://localhost:4445"

Write-Host "Starting backend with local HTTPS and blockchain trust:"
Write-Host "SSL_CERT_PATH=$env:SSL_CERT_PATH"
Write-Host "SSL_KEY_PATH=$env:SSL_KEY_PATH"
Write-Host "NODE_EXTRA_CA_CERTS=$env:NODE_EXTRA_CA_CERTS"
Write-Host "BLOCKCHAIN_URL=$env:BLOCKCHAIN_URL"

Push-Location $backendDir
try {
  npm run dev
} finally {
  Pop-Location
}
