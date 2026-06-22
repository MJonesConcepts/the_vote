# ZKID Circuit Artifacts

This folder contains the first Groth16 ZKID circuit pipeline.

## zkid_identity_v0

Public signals:

1. `nullifier`
2. `commitment`
3. `challenge`

Private signal:

- `identitySecret`

The circuit proves knowledge of `identitySecret` such that:

- `nullifier = Poseidon(identitySecret, 1)`
- `commitment = Poseidon(identitySecret, 2)`

This is a real Groth16 proof path for identity binding. It is not yet the final biometric fuzzy-extractor circuit.

## Build

Install the Circom compiler, then run from repo root:

```powershell
.\zkid\scripts\build-zkid-artifacts.ps1
```

Outputs are written to `zkid/artifacts/zkid_identity_v0/`.

Only `verification_key.json` is intended to be committed. The `.ptau`, `.zkey`, `.r1cs`, `.sym`, and generated witness files are reproducible dev artifacts. The generated key uses a development ceremony and must be replaced before production ZKID enforcement.
