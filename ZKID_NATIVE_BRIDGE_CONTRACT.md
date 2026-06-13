# ZKID Native Bridge Contract

The web app must never perform biometric enrollment directly. Android and iOS expose a narrow native bridge to the WebView after native-only checks complete.

## JavaScript Surface

The mobile shell must attach this object:

```ts
window.__iswiZkid = {
  getCapabilityStatus(): ZkidCapabilityStatus | string | Promise<ZkidCapabilityStatus | string>
}
```

Native may return either a JavaScript object or a JSON string.

## Capability Payload

```ts
type ZkidCapabilityStatus = {
  supported: boolean;
  platform?: "android" | "ios";
  isPhysicalDevice?: boolean;
  hasCamera?: boolean;
  hasBiometricHardware?: boolean;
  hasBiometricEnrollment?: boolean;
  attestationAvailable?: boolean;
  reason?: string;
};
```

`supported` must be `true` only when every required check passes.

## Required Native Checks

- Physical device only; emulators and simulators must fail.
- Camera is present and usable.
- Biometric hardware is present.
- At least one biometric is enrolled.
- Device attestation is available:
  - Android: Play Integrity or equivalent approved native attestation path.
  - iOS: App Attest or DeviceCheck.
- Minimum OS:
  - Android 10+
  - iOS 14+

## Privacy Boundary

The bridge must not expose or persist:

- fingerprint, face, iris, or biometric template data
- face vectors or feature embeddings
- liveness video
- government ID images
- name, date of birth, document number, or address

Only readiness booleans and a short failure reason may cross into the WebView.

