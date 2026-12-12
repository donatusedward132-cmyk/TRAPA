import test from "node:test";
import assert from "node:assert/strict";
import { createAccountRateLimitKey } from "./account-rate-limit-key.js";

const secret = "a-secure-test-secret-with-at-least-32-bytes";

test("email keys normalize case and whitespace before HMAC", () => {
  const a = createAccountRateLimitKey(secret, "sign_in", "email", " Person@Example.com ");
  const b = createAccountRateLimitKey(secret, "sign_in", "email", "person@example.com");
  assert.deepEqual(a, b);
  assert.equal(a.byteLength, 32);
});

test("purpose, scope and dimension are cryptographically separated", () => {
  const base = createAccountRateLimitKey(secret, "sign_in", "email", "person@example.com");
  const verify = createAccountRateLimitKey(secret, "verify_email", "email", "person@example.com");
  const resend = createAccountRateLimitKey(secret, "sign_in", "email", "person@example.com", "resend");
  const ip = createAccountRateLimitKey(secret, "sign_in", "ip", "203.0.113.8");
  assert.notDeepEqual(base, verify);
  assert.notDeepEqual(base, resend);
  assert.notDeepEqual(base, ip);
});

test("only valid trusted IP values are accepted", () => {
  assert.equal(createAccountRateLimitKey(secret, "sign_in", "ip", "2001:db8::1").byteLength, 32);
  assert.throws(() => createAccountRateLimitKey(secret, "sign_in", "ip", "203.0.113.1, 10.0.0.1"), /trusted client IP/);
});

test("invalid secrets, purposes, scopes, dimensions and emails are rejected", () => {
  assert.throws(() => createAccountRateLimitKey("short", "sign_in", "ip", "203.0.113.8"), /at least 32 bytes/);
  assert.throws(() => createAccountRateLimitKey(secret, "other", "email", "person@example.com"), /purpose/);
  assert.throws(() => createAccountRateLimitKey(secret, "sign_in", "other", "person@example.com"), /dimension/);
  assert.throws(() => createAccountRateLimitKey(secret, "sign_in", "email", "person@example.com", "other"), /scope/);
  assert.throws(() => createAccountRateLimitKey(secret, "sign_in", "email", "not-an-email"), /email/);
});
