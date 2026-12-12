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


import {
  createAccountSession,
  findActiveAccountSession,
  revokeAccountSession,
  createAccountProject,
  listAccountProjects,
  getAccountProject,
  updateAccountProject,
  deleteAccountProject
} from "./account-store.js";

function mockPool(handler) {
  const calls = [];
  const execute = async (sql, params = []) => {
    calls.push({ sql, params });
    return handler(sql, params);
  };
  return {
    calls,
    query: execute,
    async connect() {
      return { query: execute, release() { calls.push({ sql: "RELEASE", params: [] }); } };
    }
  };
}

test("account sessions persist only a 32-byte digest and support lookup/revocation", async () => {
  const digest = new Uint8Array(32).fill(7);
  const pool = mockPool((sql, params) => {
    if (sql.startsWith("INSERT")) return { rows: [{ id: "4", expires_at: "2026-12-20T00:00:00Z" }] };
    if (sql.startsWith("SELECT")) return { rows: [{ user_id: "12", expires_at: "2026-12-20T00:00:00Z", revoked_at: null }] };
    if (sql.startsWith("UPDATE")) return { rowCount: 1, rows: [{ id: "4" }] };
    throw new Error("Unexpected query");
  });
  const created = await createAccountSession(pool, "12", digest, "2026-12-20T00:00:00Z");
  assert.equal(created.id, "4");
  assert.ok(Buffer.isBuffer(pool.calls[0].params[1]));
  assert.equal(pool.calls[0].params[1].length, 32);
  assert.equal((await findActiveAccountSession(pool, digest)).user_id, "12");
  assert.equal(await revokeAccountSession(pool, digest), true);
  assert.match(pool.calls[1].sql, /revoked_at IS NULL AND expires_at > NOW\(\)/);
});

test("every project operation is scoped to the authenticated account", async () => {
  const pool = mockPool((sql) => {
    if (sql.startsWith("SELECT COUNT(*)")) return { rows: [{ project_count: "0" }] };
    if (sql.startsWith("SELECT")) return { rows: [{ id: "9", title: "Flood plan", payload: { steps: [] } }] };
    if (sql.startsWith("INSERT")) return { rows: [{ id: "9", title: "Flood plan", payload: { steps: [] } }] };
    if (sql.startsWith("UPDATE")) return { rows: [{ id: "9", title: "Updated", payload: { steps: [] } }], rowCount: 1 };
    if (sql.startsWith("DELETE")) return { rows: [{ id: "9" }], rowCount: 1 };
    return { rows: [] };
  });
  await createAccountProject(pool, "12", "Flood plan", { steps: [] });
  await listAccountProjects(pool, "12");
  await getAccountProject(pool, "12", "9");
  await updateAccountProject(pool, "12", "9", "Updated", { steps: [] });
  await deleteAccountProject(pool, "12", "9");
  for (const call of pool.calls) {
    if (!call.sql.includes("trapa_projects")) continue;
    if (call.sql.startsWith("INSERT")) {
      assert.ok(call.sql.includes("trapa_projects (user_id,"));
      assert.equal(call.params[0], "12");
    } else {
      assert.ok(call.sql.includes("user_id = $1") || call.sql.includes("user_id = $2"));
    }
  }
  const projectCalls = pool.calls.filter(call => call.sql.includes("trapa_projects"));
  const insertCall = projectCalls.find(call => call.sql.startsWith("INSERT"));
  const listCall = projectCalls.find(call => call.sql.includes("ORDER BY"));
  const getCall = projectCalls.find(call => call.sql.includes("id = $2") && call.sql.startsWith("SELECT"));
  const updateCall = projectCalls.find(call => call.sql.startsWith("UPDATE"));
  const deleteCall = projectCalls.find(call => call.sql.startsWith("DELETE"));
  assert.deepEqual(insertCall.params.slice(0, 2), ["12", "Flood plan"]);
  assert.equal(listCall.params[0], "12");
  assert.equal(getCall.params[0], "12");
  assert.equal(updateCall.params[0], "12");
  assert.equal(deleteCall.params[0], "12");
});

test("project storage rejects invalid owners, titles, payloads and oversized data", async () => {
  const pool = mockPool(() => ({ rows: [] }));
  await assert.rejects(() => createAccountProject(pool, "0", "Title", {}), /Invalid account identifier/);
  await assert.rejects(() => createAccountProject(pool, "1", "  ", {}), /Project title/);
  await assert.rejects(() => createAccountProject(pool, "1", "Title", []), /must be an object/);
  await assert.rejects(() => createAccountProject(pool, "1", "Title", { text: "x".repeat(70_000) }), /too large/);
  assert.equal(await getAccountProject(pool, "1", "not-an-id"), null);
  assert.equal(await deleteAccountProject(pool, "1", "not-an-id"), false);
});
