param(
  [string]$ApkPath = "frontend/android/app/build/outputs/apk/release/app-release.apk",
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

  if ($configText -match [regex]::Escape($ForbiddenServerUrl)) {
    throw "Release APK points at forbidden local dev server URL: $ForbiddenServerUrl"
  }
}

Write-Host "Release APK check passed."
