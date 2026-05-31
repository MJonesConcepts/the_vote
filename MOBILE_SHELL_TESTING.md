# Mobile Shell Testing

The minimal Capacitor shell loads the existing Next app over the local network and calls one native plugin method through Capacitor.

## What Exists

- Android shell: `frontend/android`
- iOS shell: `frontend/ios`
- Capacitor config: `frontend/capacitor.config.ts`
- Native method smoke test: `frontend/src/components/mobile/MobileShellProbe.tsx`

`MobileShellProbe` calls `Device.getInfo()` from `@capacitor/device` when running on a native platform and exposes the result at:

```ts
window.__iswiMobileShell
```

## Start Local App

Find the LAN IP:

```powershell
.\scripts\local-https-info.ps1
```

Use the printed IP and certificate paths for backend/frontend env values, then start the dev servers.

Backend:

```powershell
cd backend
$env:SSL_CERT_PATH="D:\SSDOffload\Downloads\Iswi\iswi\dev-certs\local-dev.pem"
$env:SSL_KEY_PATH="D:\SSDOffload\Downloads\Iswi\iswi\dev-certs\local-dev-key.pem"
$env:FRONTEND_URL="https://10.0.0.28:3000"
$env:ALLOWED_ORIGINS="https://10.0.0.28:3000,https://localhost:3000"
$env:BLOCKCHAIN_URL="https://10.0.0.28:4445"
npm run dev
```

Frontend:

```powershell
cd frontend
$env:NEXT_PUBLIC_API_URL="https://10.0.0.28:3001/api/v1"
$env:NEXT_PUBLIC_SOCKET_URL="https://10.0.0.28:3001"
$env:NEXT_PUBLIC_BLOCKCHAIN_URL="https://10.0.0.28:4445"
npm run dev -- -H 0.0.0.0 --experimental-https --experimental-https-key ../dev-certs/local-dev-key.pem --experimental-https-cert ../dev-certs/local-dev.pem
```

## Sync Capacitor For LAN

Replace `10.0.0.28` with the current LAN IP:

```powershell
cd frontend
$env:CAPACITOR_SERVER_URL="https://10.0.0.28:3000"
npx cap sync
```

## Android

Requirements:

- Android Studio or JDK installed.
- `JAVA_HOME` points to the JDK.
- Android SDK is installed.
- Physical Android device on the same Wi-Fi with USB debugging enabled.

Build/run:

```powershell
cd frontend
$env:CAPACITOR_SERVER_URL="https://10.0.0.28:3000"
npx cap run android
```

Verify in the WebView devtools console:

```js
window.__iswiMobileShell
```

It should contain native device info.

## Bitrise Debug APK

The `run_tests` workflow builds and deploys a debug APK named:

```text
iswi-debug.apk
```

To serve the APK from the local HTTPS frontend, place it here:

```text
frontend/public/downloads/iswi-debug.apk
```

Then open this page on the Android phone:

```text
https://10.0.0.28:3000/android-download
```

For an APK that opens the app on a physical device, set this Bitrise env var before running the workflow:

```text
CAPACITOR_SERVER_URL=https://YOUR-LAN-IP:3000
```

Use the same LAN IP printed by:

```powershell
.\scripts\local-https-info.ps1
```

The phone must be on the same Wi-Fi as the local frontend/backend. If `CAPACITOR_SERVER_URL` is not set, the APK still builds, but it opens the packaged placeholder instead of the live app.

The debug Android build includes a debug-only network security config that trusts user-installed CA certificates. Install the mkcert `rootCA.pem` on the phone before opening an HTTPS local app URL.

## iOS

Requirements:

- macOS with Xcode.
- Physical iPhone on the same Wi-Fi.
- Apple signing team configured in Xcode.

Build/run from macOS:

```bash
cd frontend
export CAPACITOR_SERVER_URL="https://10.0.0.28:3000"
npx cap sync ios
npx cap open ios
```

Run from Xcode, then verify:

```js
window.__iswiMobileShell
```

## Notes

- The checked-in `capacitor-web/index.html` is only a packaging placeholder.
- During development the shell opens `CAPACITOR_SERVER_URL`.
- iOS cannot be built or run from Windows.
