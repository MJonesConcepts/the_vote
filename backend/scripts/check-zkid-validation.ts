import assert from "node:assert/strict";
import {
  zkidActivitySchema,
  zkidEnrollmentChallengeSchema,
  zkidEnrollmentSubmitSchema,
  zkidSessionChallengeSchema,
  zkidSessionVerifySchema,
} from "../src/middleware/validation.js";

const hex = "0x1234567890abcdef";

function accepts(name: string, schema: { parse: (input: unknown) => unknown }, input: unknown) {
  assert.doesNotThrow(() => schema.parse(input), `${name} should accept valid input`);
}

function rejects(name: string, schema: { parse: (input: unknown) => unknown }, input: unknown) {
  assert.throws(() => schema.parse(input), undefined, `${name} should reject invalid input`);
}

accepts("enrollment challenge", zkidEnrollmentChallengeSchema, {
  body: {
    deviceAttestation: "attestation-token",
    platform: "android",
  },
});
rejects("enrollment challenge platform", zkidEnrollmentChallengeSchema, {
  body: {
    deviceAttestation: "attestation-token",
    platform: "web",
  },
});

accepts("enrollment submit", zkidEnrollmentSubmitSchema, {
  body: {
    setupToken: "x".repeat(40),
    nullifier: hex,
    commitment: hex,
    proof: { pi_a: ["1", "2"] },
    publicSignals: ["1"],
    nationality: "ZA",
    region: "Gauteng",
    helperData: hex,
    challengeId: "challenge-1",
  },
});
rejects("enrollment submit hex", zkidEnrollmentSubmitSchema, {
  body: {
    setupToken: "x".repeat(40),
    nullifier: "not-hex",
    commitment: hex,
    proof: {},
    publicSignals: ["1"],
    nationality: "ZA",
    region: "Gauteng",
    helperData: hex,
    challengeId: "challenge-1",
  },
});

accepts("session challenge", zkidSessionChallengeSchema, {
  body: {
    nullifier: hex,
  },
});

accepts("session verify", zkidSessionVerifySchema, {
  body: {
    nullifier: hex,
    proof: {},
    publicSignals: ["1"],
    challengeId: "challenge-1",
    timestamp: Date.now(),
  },
});
rejects("session verify timestamp", zkidSessionVerifySchema, {
  body: {
    nullifier: hex,
    proof: {},
    publicSignals: ["1"],
    challengeId: "challenge-1",
    timestamp: -1,
  },
});

accepts("activity", zkidActivitySchema, {
  body: {
    lastActivityAt: Date.now(),
  },
});

console.log("ZKID validation checks passed");
