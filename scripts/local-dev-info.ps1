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

$addresses = $adapters |
  ForEach-Object { $_.IPv4Address.IPAddress } |
  Where-Object {
    $_ -notlike '127.*' -and
    $_ -notlike '169.254.*'
  }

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
