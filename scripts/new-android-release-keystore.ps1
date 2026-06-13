param(
  [string]$KeystorePath = "android-release/iswi-release.jks",
  [string]$Alias = "iswi-release"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$resolvedPath = Join-Path $repoRoot $KeystorePath
$keystoreDir = Split-Path -Parent $resolvedPath

$keytool = Get-Command keytool -ErrorAction SilentlyContinue
if (-not $keytool) {
  $keytool = Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Recurse -Filter keytool.exe -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1
}

if (-not $keytool) {
  throw "keytool was not found. Install a JDK and restart the shell."
}

if (-not (Test-Path -LiteralPath $keystoreDir)) {
  New-Item -ItemType Directory -Path $keystoreDir | Out-Null
}

if (Test-Path -LiteralPath $resolvedPath) {
  throw "Keystore already exists: $resolvedPath"
}

Write-Host "Creating Android release keystore:"
Write-Host $resolvedPath

& $keytool.FullName -genkeypair `
  -v `
  -storetype JKS `
  -keystore $resolvedPath `
  -alias $Alias `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000

Write-Host ""
Write-Host "Keystore created. Back it up securely. Losing it prevents future updates signed with this key."
Write-Host "Bitrise signing values:"
Write-Host "ANDROID_KEYSTORE_PATH=<path to downloaded keystore on Bitrise>"
Write-Host "ANDROID_KEY_ALIAS=$Alias"
