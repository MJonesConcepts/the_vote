param(
  [string]$ApkPath = "frontend/public/downloads/iswi-debug.apk",
  [string]$ExpectedServerUrl = "https://10.0.0.28:3000"
)

$ErrorActionPreference = "Stop"

$resolvedApk = Resolve-Path -LiteralPath $ApkPath -ErrorAction SilentlyContinue
if (-not $resolvedApk) {
  throw "APK not found: $ApkPath"
}

$entries = tar -tf $resolvedApk.Path
$configEntry = "assets/capacitor.config.json"
$caEntry = "res/raw/iswi_local_ca.pem"
$networkConfigEntry = "res/xml/debug_network_security_config.xml"

Write-Host "APK: $($resolvedApk.Path)"
Write-Host "SHA256: $((Get-FileHash -LiteralPath $resolvedApk.Path -Algorithm SHA256).Hash)"

if ($entries -notcontains $configEntry) {
  throw "Missing $configEntry"
}

$configText = tar -xOf $resolvedApk.Path $configEntry
$config = $configText | ConvertFrom-Json
$serverUrl = $config.server.url

Write-Host "Capacitor server URL: $serverUrl"
if ($serverUrl -ne $ExpectedServerUrl) {
  throw "Expected CAPACITOR_SERVER_URL '$ExpectedServerUrl' but APK contains '$serverUrl'"
}

if ($entries -notcontains $networkConfigEntry) {
  throw "Missing $networkConfigEntry"
}

if ($entries -notcontains $caEntry) {
  throw "Missing $caEntry. This APK was not built from the local mkcert CA commit."
}

Write-Host "Bundled debug CA: present"
Write-Host "APK check passed."
