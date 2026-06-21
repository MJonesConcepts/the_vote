# Release Notes

## Iswi-Linc Staging Release - 2026-06-21

This staging release brings the app, Android shell, desktop shell, and verification-node surfaces under the Iswi-Linc name while continuing the ZKID and verification-node rollout.

### Highlights

- Renamed the Android package to `co.iswi_linc.app` for the Play Console app.
- Updated Iswi-Linc branding across the web app, Android app, desktop app, chain explorer, icons, favicons, and download surfaces.
- Added Android ZKID biometric setup and sign-in paths backed by the native Android plugin.
- Enabled Android Play Integrity configuration on staging and normalized nonce verification.
- Added superuser-only test user reset/delete tools for repeatable signup and ZKID testing without bypassing the normal user flow.
- Added Android call readiness checks and improved incoming-call answer behavior across current and older Android devices.
- Integrated verification-node controls into Android and desktop settings.
- Added staging chain explorer branding and node-list cleanup behavior.
- Moved Android APK distribution to the dedicated staging download page.

### Android

- Current staging APK is served from `https://staging.iswi.co.za/android-download/`.
- The old direct public APK path is no longer the intended install surface.
- Release builds are signed locally and include build metadata for the Git commit and staging server URL.
- Current Android package name is `co.iswi_linc.app`.

### ZKID

- Users can set up or reset mobile biometrics for ZKID from settings.
- ZKID sign-in now requires the Iswi-Linc mobile app with biometrics enabled for normal users.
- Superusers bypass the pre-login biometric gate so administrative recovery and test-user cleanup remain possible.
- Android Play Integrity is configured on staging, but Play Console recognition depends on uploading a signed build with the correct package name.

### Verification Node

- Android and desktop now expose verification-node controls from settings.
- Staging chain URLs use `staging-chain.iswi.co.za`.
- The staging node explorer uses Iswi-Linc branding and removes stale nodes from counts after they have not been seen for more than three days.

### Known Follow-Ups

- Upload the signed `co.iswi_linc.app` AAB to Play Console so Play Integrity can recognize the app version.
- Continue full ZKID enrollment/sign-in testing after Play Console recognizes the uploaded build.
- Smooth the Android incoming-call answer flow further where device OEM settings affect full-screen call UI.

