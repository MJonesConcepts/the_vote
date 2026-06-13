# Iswi Telecom Test App

Standalone Android app for validating self-managed Telecom behavior before it is ported into Iswi.

This app is intentionally native-only:

- no Capacitor
- no WebView
- no LiveKit
- no auth
- no Iswi API calls

## Components

- `TestFcmService`
- `VoiceConnectionService`
- `TestConnection`
- `IncomingCallActivity`
- `InCallActivity`
- `MainActivity` with a manual incoming-call trigger

## Setup

1. Open `telecom-test-android` in Android Studio.
2. Add a Firebase Android app for package `co.za.iswi.telecomtest`.
3. Place `google-services.json` in `app/`.
4. Build and install on a physical Samsung Galaxy device.
5. Grant notification permission and set full-screen intent permission if Android asks.

## Test Cases

- Incoming call while unlocked.
- Incoming call while locked.
- Answer while locked.
- Stay in native in-call UI.
- Launch the main app only after unlock.

