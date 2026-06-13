# Mobile Architecture Decision for ZKID and Telecom

## Decision

Use a Capacitor-based mobile shell around the existing Next.js frontend, with native Android and iOS plugins for ZKID enrollment/authentication and telecom behavior.

## Why

- The current app is already a Next.js web application with a large implemented surface area.
- `atvi.md` is explicitly written for Capacitor + LiveKit.
- Telecom cannot be solved reliably in a WebView-only layer. Android needs native Telecom/ConnectionService behavior, and iOS needs native PushKit/CallKit behavior.
- ZKID enrollment cannot be trusted to ordinary browser JavaScript. Device attestation, biometric availability checks, secure keychain/keystore access, liveness, ID capture, NFC passport handling, and proof generation need native modules.
- Tauri dependencies exist in `frontend/package.json`, but no `frontend/src-tauri` project exists in this checkout, so Tauri is not currently scaffolded.
- The ZKID guide recommends React Native, but the hard requirement is native API access. Capacitor can satisfy that with native plugins while preserving the existing app and matching the telecom guide.

## Constraints

- Enrollment is mobile-only and physical-device-only.
- No desktop or emulator enrollment path.
- No facial recognition for authentication or identity. Liveness is presence-only.
- No raw biometric, feature vector, face embedding, ID image, document number, DOB, name, or address may be sent to the server or stored.
- ZKID-sensitive logic must be in native mobile code or audited proof code, not plain WebView app code.
- Telecom ringing and answer/decline UX must be native. LiveKit/WebRTC starts only after answer.

## Sources Consulted

- `ZKID_Developer_Implementation_Plan.docx`
- `atvi.md`
- Capacitor documentation: https://capacitorjs.com/docs
- Android BiometricPrompt: https://developer.android.com/reference/android/hardware/biometrics/BiometricPrompt
- Android Credential Manager/passkeys: https://developer.android.com/identity/passkeys
- Android Telecom ConnectionService: https://developer.android.com/reference/android/telecom/ConnectionService
- Apple LAContext: https://developer.apple.com/documentation/localauthentication/lacontext
- Apple passkeys: https://developer.apple.com/documentation/authenticationservices/supporting-passkeys
- Apple PushKit/CallKit: https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit

## Next Step

Create the minimal Capacitor shell and one native capability probe plugin. The first test should prove the app can run on physical Android/iOS and call native code before any ZKID enrollment work begins.
