import test from "node:test";
import assert from "node:assert/strict";
import {
  createOpaqueToken,
  hashOpaqueToken,
  formatSessionCookie,
  formatExpiredSessionCookie,
  readSessionCookie,
  isSessionActive,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS
} from "./account-security.js";

test("session cookie is secure, HttpOnly, host-only and bounded to the session TTL", () => {
  const token = "A".repeat(43);
  const cookie = formatSessionCookie(token);
  assert.ok(cookie.startsWith(SESSION_COOKIE_NAME + "=" + token));
  assert.match(cookie, /; Path=\//);
  assert.ok(cookie.includes("; Max-Age=" + SESSION_TTL_SECONDS));
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Lax/);
  assert.doesNotMatch(cookie, /; Domain=/i);
  assert.throws(() => formatSessionCookie("short"), /Invalid session token/);
  assert.throws(() => formatSessionCookie(token, SESSION_TTL_SECONDS + 1), /Invalid session cookie lifetime/);
});

test("expired cookie clears the same host-only session cookie", () => {
  const cookie = formatExpiredSessionCookie();
  assert.ok(cookie.startsWith(SESSION_COOKIE_NAME + "="));
  assert.match(cookie, /; Max-Age=0/);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Lax/);
  assert.doesNotMatch(cookie, /; Domain=/i);
});

test("cookie parser accepts exactly one well-formed session token", () => {
  const token = "B".repeat(43);
  assert.equal(readSessionCookie("other=value; " + SESSION_COOKIE_NAME + "=" + token), token);
  assert.equal(readSessionCookie(SESSION_COOKIE_NAME + "=" + token + "; " + SESSION_COOKIE_NAME + "=" + "C".repeat(43)), null);
  assert.equal(readSessionCookie(SESSION_COOKIE_NAME + "=short"), null);
  assert.equal(readSessionCookie(SESSION_COOKIE_NAME + "=" + "D".repeat(43) + "%3Badmin=true"), null);
  assert.equal(readSessionCookie("x".repeat(8193)), null);
  assert.equal(readSessionCookie(undefined), null);
});

test("session expiry check rejects revoked, missing, invalid and expired sessions", () => {
  const now = Date.parse("2026-12-13T12:00:00.000Z");
  assert.equal(isSessionActive({ expiresAt: now + 1000 }, now), true);
  assert.equal(isSessionActive({ expiresAt: new Date(now + 1000) }, now), true);
  assert.equal(isSessionActive({ expiresAt: now }, now), false);
  assert.equal(isSessionActive({ expiresAt: now + 1000, revokedAt: now - 1 }, now), false);
  assert.equal(isSessionActive({ expiresAt: "not-a-date" }, now), false);
  assert.equal(isSessionActive(null, now), false);
});

test("opaque token hashing is deterministic and never returns the raw token", async () => {
  const token = createOpaqueToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const first = await hashOpaqueToken(token);
  const second = await hashOpaqueToken(token);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, second);
  assert.notEqual(first, token);
  await assert.rejects(() => hashOpaqueToken("too-short"), /Invalid opaque token/);
});
