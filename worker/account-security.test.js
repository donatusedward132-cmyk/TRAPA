import test from "node:test";
import assert from "node:assert/strict";
import { createOpaqueToken, hashOpaqueToken, normalizeEmail } from "./account-security.js";

test("normalizes email addresses before account lookup", () => {
  assert.equal(normalizeEmail("  Person@Example.COM "), "person@example.com");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail("two@@example.com"), null);
  assert.equal(normalizeEmail("a b@example.com"), null);
  assert.equal(normalizeEmail("x".repeat(250) + "@example.com"), null);
  assert.equal(normalizeEmail(null), null);
});

test("creates unique high-entropy URL-safe opaque tokens", () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test("stores a fixed-length SHA-256 digest rather than a raw token", async () => {
  const token = createOpaqueToken();
  const digest = await hashOpaqueToken(token);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, token);
  assert.equal(await hashOpaqueToken(token), digest);
  await assert.rejects(() => hashOpaqueToken("short"), /Invalid opaque token/);
});
