param(
  [ValidateSet('status', 'deploy', 'verify', 'logs', 'upload-apk')]
  [string]$Action = 'status',

  [string]$HostName = '162.212.158.120',
  [string]$SshUser = 'root',
  [string]$RemoteRoot = '/var/www/iswi-staging/iswi-mobile-lab',
  [string]$Branch = 'main',
  [string]$ApkPath = 'frontend/public/downloads/iswi-release.apk'
)

$ErrorActionPreference = 'Stop'

function Invoke-Remote {
  param([Parameter(Mandatory = $true)][string]$Script)

  $target = "$SshUser@$HostName"
  $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Script))
  ssh $target "printf '%s' '$encoded' | base64 -d | bash"
}

switch ($Action) {
  'status' {
    Invoke-Remote @"
set -euo pipefail
cd '$RemoteRoot'
echo 'Repo:'
git status --short --branch
echo
echo 'Commit:'
git log -1 --oneline
echo
echo 'PM2:'
pm2 list
"@
  }

  'deploy' {
    Invoke-Remote @"
set -euo pipefail
cd '$RemoteRoot'
git fetch origin '$Branch'
git checkout '$Branch'
git pull --ff-only origin '$Branch'

cd '$RemoteRoot/backend'
npm ci
npx prisma generate
npm run build

cd '$RemoteRoot/frontend'
npm ci
CAPACITOR_SERVER_URL=https://staging.iswi.co.za npm run build

pm2 restart iswi-staging-backend
pm2 restart iswi-staging-frontend
pm2 restart iswi-staging-blockchain
pm2 save
"@
  }

  'verify' {
    Invoke-Remote @"
set -euo pipefail
echo 'Frontend title:'
curl -sk https://127.0.0.1 -H 'Host: staging.iswi.co.za' | grep -i '<title' | head -1
echo
echo 'Download page:'
curl -I https://staging.iswi.co.za/android-download/
echo
echo 'API health:'
curl -sk https://127.0.0.1/api/v1/health -H 'Host: api-staging.iswi.co.za'
echo
echo 'Chain stats:'
curl -sk https://127.0.0.1/stats -H 'Host: chain-staging.iswi.co.za'
"@
  }

  'logs' {
    Invoke-Remote @"
set -euo pipefail
pm2 logs iswi-staging-frontend --lines 40 --nostream
pm2 logs iswi-staging-backend --lines 40 --nostream
pm2 logs iswi-staging-blockchain --lines 40 --nostream
"@
  }

  'upload-apk' {
    $resolvedApk = Resolve-Path -LiteralPath $ApkPath
    $remoteDir = "$RemoteRoot/frontend/public/downloads"
    $remotePath = "$remoteDir/iswi-release.apk"
    $target = "$SshUser@$HostName"

    Invoke-Remote "mkdir -p '$remoteDir'"
    scp $resolvedApk.Path "${target}:$remotePath"
    Invoke-Remote "ls -lh '$remotePath'"
  }
}
