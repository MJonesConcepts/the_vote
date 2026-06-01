# Android Release Builds

Use release builds for non-developer installs. Debug APKs are for local testing only.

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

For direct APK distribution, build:

```bash
cd "$BITRISE_SOURCE_DIR/frontend"
npm ci
npx cap sync android
cd android
./gradlew :app:assembleRelease
```

For Google Play internal or closed testing, prefer an AAB:

```bash
cd "$BITRISE_SOURCE_DIR/frontend/android"
./gradlew :app:bundleRelease
```

Release artifacts must not contain the local mkcert CA and must not point at a local LAN URL.

## Local Verification

After creating a release APK:

```powershell
.\scripts\check-android-release-apk.ps1
```
