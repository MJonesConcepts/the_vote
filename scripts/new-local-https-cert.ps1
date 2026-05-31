$ErrorActionPreference = 'Stop'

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
  Write-Host "No physical LAN IPv4 address found."
  exit 1
}

$mkcert = Get-Command mkcert -ErrorAction SilentlyContinue
if (-not $mkcert) {
  Write-Host "mkcert is required for trusted local HTTPS certificates."
  Write-Host ""
  Write-Host "Install it, then rerun this script:"
  Write-Host "  winget install FiloSottile.mkcert"
  Write-Host "  mkcert -install"
  exit 1
}

$certDir = Join-Path (Get-Location) 'dev-certs'
$certPath = Join-Path $certDir 'local-dev.pem'
$keyPath = Join-Path $certDir 'local-dev-key.pem'

New-Item -ItemType Directory -Force -Path $certDir | Out-Null

mkcert -install
mkcert -key-file $keyPath -cert-file $certPath localhost 127.0.0.1 ::1 $ip

Write-Host ""
Write-Host "Created local HTTPS certs:"
Write-Host "Cert: $certPath"
Write-Host "Key:  $keyPath"
Write-Host ""
Write-Host "LAN HTTPS URLs:"
Write-Host "Frontend:   https://$ip`:3000"
Write-Host "Backend:    https://$ip`:3001/api/v1"
Write-Host "Blockchain: https://$ip`:4445"
Write-Host ""
Write-Host "Install/trust the mkcert root CA on test phones before using these URLs."
