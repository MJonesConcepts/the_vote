param(
  [string]$ApkPath = "frontend/android/app/build/outputs/apk/release/app-release.apk",
  [string]$ExpectedServerUrl = "https://staging.iswi.co.za",
  [string]$ForbiddenServerUrl = "https://10.0.0.28:3000"
)

$ErrorActionPreference = "Stop"

$resolvedApk = Resolve-Path -LiteralPath $ApkPath -ErrorAction SilentlyContinue
if (-not $resolvedApk) {
  throw "APK not found: $ApkPath"
}

$entries = tar -tf $resolvedApk.Path

Write-Host "APK: $($resolvedApk.Path)"
Write-Host "SHA256: $((Get-FileHash -LiteralPath $resolvedApk.Path -Algorithm SHA256).Hash)"

if ($entries -contains "res/raw/iswi_local_ca.pem") {
  throw "Release APK contains debug local CA resource."
}

if ($entries -contains "assets/capacitor.config.json") {
  $configText = tar -xOf $resolvedApk.Path assets/capacitor.config.json
  Write-Host "Capacitor config:"
  Write-Host $configText
  $config = $configText | ConvertFrom-Json
  $serverUrl = $config.server.url

  if ($serverUrl -ne $ExpectedServerUrl) {
    throw "Release APK points at '$serverUrl', expected '$ExpectedServerUrl'."
  }

  if ($configText -match [regex]::Escape($ForbiddenServerUrl)) {
    throw "Release APK points at forbidden local dev server URL: $ForbiddenServerUrl"
  }
} else {
  throw "Missing assets/capacitor.config.json"
}

if ($entries -contains "assets/iswi-build-info.json") {
  $buildInfoText = tar -xOf $resolvedApk.Path assets/iswi-build-info.json
  Write-Host "Build info:"
  Write-Host $buildInfoText
  $buildInfo = $buildInfoText | ConvertFrom-Json

  if ($buildInfo.capacitorServerUrl -ne $ExpectedServerUrl) {
    throw "Release APK build info server URL '$($buildInfo.capacitorServerUrl)' does not match '$ExpectedServerUrl'."
  }
} else {
  throw "Missing assets/iswi-build-info.json"
}

Write-Host "Release APK check passed."
