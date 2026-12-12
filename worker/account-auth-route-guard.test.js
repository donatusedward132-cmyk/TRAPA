import test from "node:test";
import assert from "node:assert/strict";
import { GENERIC_AUTH_ACCEPTED, protectAccountAuthRequest } from "./account-auth-route-guard.js";

const secret = "a-secure-test-secret-with-at-least-32-bytes";
const input = {
  pool: { query: async () => ({ rows: [{ request_count: 1, retry_after_seconds: 60 }] }) },
  secret, purpose: "sign_in", trustedClientIp: "203.0.113.9", email: "Person@example.com"
};

test("normal authentication checks independent IP and email limits", async () => {
  const calls = [];
  const result = await protectAccountAuthRequest({
    ...input,
    pool: { query: async (sql, params) => { calls.push({ sql, params }); return { rows: [{ request_count: 1, retry_after_seconds: 60 }] }; } }
  });
  assert.equal(result.allowed, true);
  assert.equal(calls.length, 2);
  assert.notDeepEqual(calls[0].params[0], calls[1].params[0]);
});

test("resend cooldown uses a separate one-per-minute email key", async () => {
  const calls = [];
  await protectAccountAuthRequest({
    ...input, isResend: true,
    pool: { query: async (sql, params) => { calls.push({ sql, params }); return { rows: [{ request_count: 1, retry_after_seconds: 60 }] }; } }
  });
  assert.equal(calls.length, 2);
  assert.notDeepEqual(calls[0].params[0], calls[1].params[0]);
  assert.equal(calls[1].params[2], 1);
  assert.equal(calls[1].params[1], 60);
});

test("rate limit denial stops before the email counter and exposes retry delay", async () => {
  let calls = 0;
  const result = await protectAccountAuthRequest({
    ...input,
    pool: { query: async () => { calls++; return { rows: [] }; } }
  });
  assert.deepEqual(result, { allowed: false, retryAfterSeconds: 900 });
  assert.equal(calls, 1);
});

test("database errors fail closed and generic response does not reveal account state", async () => {
  await assert.rejects(protectAccountAuthRequest({
    ...input, pool: { query: async () => { throw new Error("database unavailable"); } }
  }), /database unavailable/);
  assert.deepEqual(GENERIC_AUTH_ACCEPTED, {
    accepted: true,
    message: "If the address can receive this message, instructions will arrive shortly."
  });
});
