$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$frontendDir = Join-Path $repoRoot "frontend"
$certPath = Join-Path $repoRoot "dev-certs\local-dev.pem"
$keyPath = Join-Path $repoRoot "dev-certs\local-dev-key.pem"

if (-not (Test-Path -LiteralPath $certPath)) {
  throw "Missing HTTPS cert: $certPath. Run scripts\new-local-https-cert.ps1 first."
}

if (-not (Test-Path -LiteralPath $keyPath)) {
  throw "Missing HTTPS key: $keyPath. Run scripts\new-local-https-cert.ps1 first."
}

$adapters = Get-NetIPConfiguration |
  Where-Object {
    $_.IPv4Address -and
    $_.NetAdapter.Status -eq 'Up' -and
    $_.InterfaceAlias -notmatch 'vEthernet|WSL|Hyper-V|Loopback|Bluetooth|Virtual|VMware|VirtualBox'
  } |
  Sort-Object @{
    Expression = {
      if ($_.InterfaceAlias -match 'Wi-Fi|Wireless') { 0 }
      elseif ($_.InterfaceAlias -match 'Ethernet') { 1 }
      else { 2 }
    }
  }

$ip = $adapters |
  ForEach-Object { $_.IPv4Address.IPAddress } |
  Where-Object {
    $_ -notlike '127.*' -and
    $_ -notlike '169.254.*'
  } |
  Select-Object -First 1

if (-not $ip) {
  throw "No physical LAN IPv4 address found."
}

$env:NEXT_PUBLIC_API_URL = "https://$ip`:3001/api/v1"
$env:NEXT_PUBLIC_SOCKET_URL = "https://$ip`:3001"
$env:NEXT_PUBLIC_BLOCKCHAIN_URL = "https://$ip`:4445"
Remove-Item Env:TAURI_DEV_HOST -ErrorAction SilentlyContinue
Remove-Item Env:NEXT_DEV_ASSET_ORIGIN -ErrorAction SilentlyContinue

Write-Host "Starting frontend over local HTTPS:"
Write-Host "NEXT_PUBLIC_API_URL=$env:NEXT_PUBLIC_API_URL"
Write-Host "NEXT_PUBLIC_SOCKET_URL=$env:NEXT_PUBLIC_SOCKET_URL"
Write-Host "NEXT_PUBLIC_BLOCKCHAIN_URL=$env:NEXT_PUBLIC_BLOCKCHAIN_URL"
Write-Host "Frontend: https://$ip`:3000"

Push-Location $frontendDir
try {
  npm run dev -- -H 0.0.0.0 --experimental-https --experimental-https-key ../dev-certs/local-dev-key.pem --experimental-https-cert ../dev-certs/local-dev.pem
} finally {
  Pop-Location
}
