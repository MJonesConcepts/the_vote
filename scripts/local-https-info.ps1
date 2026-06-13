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

$root = (Get-Location).Path
$certPath = Join-Path $root 'dev-certs\local-dev.pem'
$keyPath = Join-Path $root 'dev-certs\local-dev-key.pem'
$caPath = Join-Path $env:LOCALAPPDATA 'mkcert\rootCA.pem'

Write-Host "LAN IP: $ip"
Write-Host ""
Write-Host "Frontend:   https://$ip`:3000"
Write-Host "Backend:    https://$ip`:3001/api/v1"
Write-Host "Blockchain: https://$ip`:4445"
Write-Host ""
Write-Host "Certificate:"
Write-Host "SSL_CERT_PATH=$certPath"
Write-Host "SSL_KEY_PATH=$keyPath"
Write-Host "NODE_EXTRA_CA_CERTS=$caPath"
Write-Host "BLOCKCHAIN_URL=https://$ip`:4445"
Write-Host ""
Write-Host "Frontend env:"
Write-Host "NEXT_PUBLIC_API_URL=https://$ip`:3001/api/v1"
Write-Host "NEXT_PUBLIC_SOCKET_URL=https://$ip`:3001"
Write-Host "NEXT_PUBLIC_BLOCKCHAIN_URL=https://$ip`:4445"
Write-Host ""
Write-Host "Capacitor:"
Write-Host "CAPACITOR_SERVER_URL=https://$ip`:3000"
