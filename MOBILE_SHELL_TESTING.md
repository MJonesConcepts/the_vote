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
.\scripts\local-dev-info.ps1
```

Use the printed IP for backend/frontend env values, then start the dev servers.

Backend:

```powershell
cd backend
npm run dev
```

Frontend:

```powershell
cd frontend
$env:TAURI_DEV_HOST="10.0.0.28"
npm run dev -- -H 0.0.0.0
```

## Sync Capacitor For LAN

Replace `10.0.0.28` with the current LAN IP:

```powershell
cd frontend
$env:CAPACITOR_SERVER_URL="http://10.0.0.28:3000"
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
$env:CAPACITOR_SERVER_URL="http://10.0.0.28:3000"
npx cap run android
```

Verify in the WebView devtools console:

```js
window.__iswiMobileShell
```

It should contain native device info.

## iOS

Requirements:

- macOS with Xcode.
- Physical iPhone on the same Wi-Fi.
- Apple signing team configured in Xcode.

Build/run from macOS:

```bash
cd frontend
export CAPACITOR_SERVER_URL="http://10.0.0.28:3000"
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

