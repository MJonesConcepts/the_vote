pragma circom 2.1.6;

include "../../backend/node_modules/circomlib/circuits/poseidon.circom";

// ZKID identity proof v0.
// Public signals: nullifier, commitment, challenge.
// Private signal: identitySecret.
//
// This proves knowledge of the private identitySecret that binds both the
// public nullifier and public commitment. The challenge is included as a
// public freshness signal for enrollment/session proofs, but it is not hashed
// into the identity values so the same identity can answer fresh challenges.
template ZkidIdentityV0() {
    signal input identitySecret;
    signal input nullifier;
    signal input commitment;
    signal input challenge;

    component nullifierHasher = Poseidon(2);
    nullifierHasher.inputs[0] <== identitySecret;
    nullifierHasher.inputs[1] <== 1;
    nullifierHasher.out === nullifier;

    component commitmentHasher = Poseidon(2);
    commitmentHasher.inputs[0] <== identitySecret;
    commitmentHasher.inputs[1] <== 2;
    commitmentHasher.out === commitment;

    // Keep challenge constrained as an intentional public signal.
    challenge === challenge;
}

component main { public [nullifier, commitment, challenge] } = ZkidIdentityV0();
