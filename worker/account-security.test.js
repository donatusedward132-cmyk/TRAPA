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

import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  formatExpiredSessionCookie,
  formatSessionCookie,
  isSessionActive,
  readSessionCookie
} from "./account-security.js";

test("formats session cookies with secure __Host- attributes", () => {
  const token = createOpaqueToken();
  const cookie = formatSessionCookie(token);
  assert.ok(cookie.startsWith(`${SESSION_COOKIE_NAME}=${token};`));
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.throws(() => formatSessionCookie("bad"), /Invalid session token/);
  assert.throws(() => formatSessionCookie(token, SESSION_TTL_SECONDS + 1), /Invalid session cookie lifetime/);
});

test("clears the session cookie using matching security attributes", () => {
  const cookie = formatExpiredSessionCookie();
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
});

test("reads exactly one well-formed session cookie", () => {
  const token = createOpaqueToken();
  assert.equal(readSessionCookie(`theme=dark; ${SESSION_COOKIE_NAME}=${token}`), token);
  assert.equal(readSessionCookie(`${SESSION_COOKIE_NAME}=bad`), null);
  assert.equal(readSessionCookie(`${SESSION_COOKIE_NAME}=${token}; ${SESSION_COOKIE_NAME}=${token}`), null);
  assert.equal(readSessionCookie("theme=dark"), null);
  assert.equal(readSessionCookie("x".repeat(9000)), null);
});

test("rejects revoked, expired, and malformed sessions", () => {
  const now = Date.UTC(2026, 11, 11);
  assert.equal(isSessionActive({ expiresAt: now + 1000, revokedAt: null }, now), true);
  assert.equal(isSessionActive({ expiresAt: now, revokedAt: null }, now), false);
  assert.equal(isSessionActive({ expiresAt: now + 1000, revokedAt: now - 1 }, now), false);
  assert.equal(isSessionActive({ expiresAt: "not-a-date", revokedAt: null }, now), false);
  assert.equal(isSessionActive(null, now), false);
});

test("session expiry accepts Date values and rejects sessions without a valid expiry", () => {
  const now = Date.UTC(2026, 11, 13);
  assert.equal(isSessionActive({ expiresAt: new Date(now + 1000) }, now), true);
  assert.equal(isSessionActive({ expiresAt: now - 1 }, now), false);
  assert.equal(isSessionActive({ expiresAt: "invalid" }, now), false);
});

test("cookie parser rejects duplicate names even when token values differ", () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();
  assert.equal(readSessionCookie(`${SESSION_COOKIE_NAME}=${first}; ${SESSION_COOKIE_NAME}=${second}`), null);
  assert.equal(readSessionCookie(`${SESSION_COOKIE_NAME}=${first}%3Bextra`), null);
  assert.equal(readSessionCookie(undefined), null);
});
