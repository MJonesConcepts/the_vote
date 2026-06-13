# Android Release Builds

Use release builds for all Android user testing and non-developer installs.

## Create A Release Keystore

Install a JDK, then run:

```powershell
.\scripts\new-android-release-keystore.ps1
```

Back up the generated keystore securely. Do not commit it.

## Bitrise Signing Inputs

Upload the keystore to Bitrise code signing, then expose these values to the build:

```text
ANDROID_KEYSTORE_PATH
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
```

Use the Bitrise `build_apk` workflow for direct APK distribution. Set:

```text
CAPACITOR_SERVER_URL=https://staging.iswi.co.za
```

The Bitrise app config should not define `run_tests`, `run_instrumented_tests`, pipelines, or automatic push triggers for Android staging APKs.

The workflow builds both:

```text
iswi-release.apk
iswi-release.aab
```

Release artifacts must not contain the local mkcert CA, must not point at a local LAN URL, and must include `assets/iswi-build-info.json` proving the Git commit and `CAPACITOR_SERVER_URL`.

## Local Verification

After downloading a release APK:

```powershell
.\scripts\check-android-release-apk.ps1 -ApkPath "D:\path\to\iswi-release.apk" -ExpectedServerUrl "https://staging.iswi.co.za"
```
