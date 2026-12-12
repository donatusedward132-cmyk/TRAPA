import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  encryptPushSubscriptionValue,
  decryptPushSubscriptionValue,
  hashPushSubscriptionEndpoint
} from "./push-subscription-crypto.js";

const key = randomBytes(32).toString("base64url");
const otherKey = randomBytes(32).toString("base64url");
const endpoint = "https://push.example.test/subscription/opaque-token";
const publicKey = "B".repeat(80);
const authSecret = "secret-auth-value";

test("push subscription fields encrypt and decrypt for the same account and field", () => {
  for (const [field, value] of [
    ["endpoint", endpoint],
    ["p256dh", publicKey],
    ["auth", authSecret]
  ]) {
    const encrypted = encryptPushSubscriptionValue(value, key, "42", field);
    assert.ok(encrypted instanceof Uint8Array);
    assert.ok(encrypted.byteLength >= 29);
    assert.notEqual(encrypted.toString("utf8"), value);
    assert.equal(decryptPushSubscriptionValue(encrypted, key, "42", field), value);
  }
});

test("encryption uses a fresh nonce for each value", () => {
  const first = encryptPushSubscriptionValue(endpoint, key, "42", "endpoint");
  const second = encryptPushSubscriptionValue(endpoint, key, "42", "endpoint");
  assert.notDeepEqual(first.subarray(0, 12), second.subarray(0, 12));
  assert.notDeepEqual(first, second);
});

test("ciphertext cannot be decrypted with another key, account, or field", () => {
  const encrypted = encryptPushSubscriptionValue(endpoint, key, "42", "endpoint");
  assert.throws(() => decryptPushSubscriptionValue(encrypted, otherKey, "42", "endpoint"));
  assert.throws(() => decryptPushSubscriptionValue(encrypted, key, "43", "endpoint"));
  assert.throws(() => decryptPushSubscriptionValue(encrypted, key, "42", "p256dh"));
});

test("tampering with the IV, authentication tag, or ciphertext is rejected", () => {
  const encrypted = encryptPushSubscriptionValue(endpoint, key, "42", "endpoint");
  for (const index of [0, 12, encrypted.length - 1]) {
    const changed = Buffer.from(encrypted);
    changed[index] ^= 1;
    assert.throws(() => decryptPushSubscriptionValue(changed, key, "42", "endpoint"));
  }
});

test("key, owner ID, field, and ciphertext inputs are strictly validated", () => {
  assert.throws(() => encryptPushSubscriptionValue(endpoint, "not-a-key", "42", "endpoint"));
  assert.throws(() => encryptPushSubscriptionValue(endpoint, key, "0", "endpoint"));
  assert.throws(() => encryptPushSubscriptionValue(endpoint, key, "9223372036854775808", "endpoint"));
  assert.throws(() => encryptPushSubscriptionValue(endpoint, key, "42", "unknown"));
  assert.throws(() => encryptPushSubscriptionValue("", key, "42", "endpoint"));
  assert.throws(() => decryptPushSubscriptionValue("not-binary", key, "42", "endpoint"));
});

test("field byte limits are enforced before encryption", () => {
  assert.throws(() => encryptPushSubscriptionValue("x".repeat(8165), key, "42", "endpoint"));
  assert.throws(() => encryptPushSubscriptionValue("x".repeat(997), key, "42", "p256dh"));
  assert.throws(() => encryptPushSubscriptionValue("x".repeat(997), key, "42", "auth"));
});


test("endpoint lookup uses a stable keyed 32-byte digest without exposing the URL", () => {
  const first = hashPushSubscriptionEndpoint(endpoint, key);
  const second = hashPushSubscriptionEndpoint(endpoint, key);
  const other = hashPushSubscriptionEndpoint(endpoint, otherKey);
  assert.equal(first.byteLength, 32);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, other);
  assert.notEqual(first.toString("utf8"), endpoint);
});

test("endpoint hashing rejects non-HTTPS, malformed, credentialed, and oversized URLs", () => {
  assert.throws(() => hashPushSubscriptionEndpoint("http://push.example.test/x", key));
  assert.throws(() => hashPushSubscriptionEndpoint("not-a-url", key));
  assert.throws(() => hashPushSubscriptionEndpoint("https://user:pass@push.example.test/x", key));
  assert.throws(() => hashPushSubscriptionEndpoint("https://push.example.test/" + "x".repeat(8200), key));
});
