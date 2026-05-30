$addresses = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object {
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*' -and
    $_.PrefixOrigin -ne 'WellKnown'
  } |
  Select-Object -ExpandProperty IPAddress

if (-not $addresses) {
  Write-Host "No LAN IPv4 address found."
  exit 1
}

$ip = $addresses | Select-Object -First 1

Write-Host "LAN IP: $ip"
Write-Host ""
Write-Host "Frontend:   http://$ip`:3000"
Write-Host "Backend:    http://$ip`:3001/api/v1"
Write-Host "Blockchain: http://$ip`:4445"
Write-Host ""
Write-Host "Frontend env:"
Write-Host "NEXT_PUBLIC_API_URL=http://$ip`:3001/api/v1"
Write-Host "NEXT_PUBLIC_SOCKET_URL=http://$ip`:3001"
Write-Host "NEXT_PUBLIC_BLOCKCHAIN_URL=http://$ip`:4445"
