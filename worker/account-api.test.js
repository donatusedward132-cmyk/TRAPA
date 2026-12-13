import test from "node:test";
import assert from "node:assert/strict";
import { createAccountApi } from "./account-api.js";

const ORIGIN = "https://app.trapa.example";
const TOKEN = "A".repeat(43);
const SESSION = "B".repeat(43);
const pool = { query: async () => ({ rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) };

function makeApi(overrides = {}) {
  const calls = [];
  const repository = {
    createSignInChallenge: async (_pool, email) => ({ email, token: TOKEN, expiresInSeconds: 900 }),
    verifySignInChallenge: async () => ({ userId: "101", sessionToken: SESSION, expiresInSeconds: 3600 }),
    findActiveAccountSession: async (_pool, token) => token === SESSION ? ({ userId: "101", email: "owner@example.com" }) : null,
    revokeAccountSession: async (_pool, token) => { calls.push(["revoke", token]); return true; },
    listAccountProjects: async (_pool, userId) => { calls.push(["list", userId]); return [{ id: "7", title: "Test" }]; },
    getAccountProject: async (_pool, userId, id) => { calls.push(["get", userId, id]); return id === "7" ? { id, title: "Test" } : null; },
    createAccountProject: async (_pool, userId, title, payload) => { calls.push(["create", userId, title, payload]); return { id: "8", title, payload }; },
    updateAccountProject: async (_pool, userId, id, title, payload) => { calls.push(["update", userId, id, title, payload]); return { id, title, payload }; },
    deleteAccountProject: async (_pool, userId, id) => { calls.push(["delete", userId, id]); return id === "7"; }
  };
  const limits = [];
  const rateLimiter = { limit: async ({ key }) => { limits.push(key); return { success: true }; } };
  const sendMessages = [];
  const handler = createAccountApi({
    pool, rateLimiter, enabled: true, allowedOrigin: ORIGIN,
    repository, sendSignInLink: async message => { sendMessages.push(message); },
    ...overrides
  });
  return { handler, calls, limits, sendMessages };
}

function req(path, { method = "GET", body, origin = ORIGIN, cookie } = {}) {
  const headers = new Headers();
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request("https://api.trapa.example" + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
}

test("customer account API is fail-closed until explicitly enabled", async () => {
  const handler = createAccountApi({ pool, rateLimiter: { limit: async () => ({ success: true }) }, allowedOrigin: ORIGIN });
  const response = await handler(req("/api/account/projects"));
  assert.equal(response.status, 503);
});

test("rejects state-changing requests from an unapproved origin", async () => {
  const { handler, calls } = makeApi();
  const response = await handler(req("/api/account/projects", { method: "POST", origin: "https://attacker.example", body: { title: "x", payload: {} } }));
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test("requires authentication and scopes individual project reads to the signed-in owner", async () => {
  const { handler, calls } = makeApi();
  const denied = await handler(req("/api/account/projects/7"));
  assert.equal(denied.status, 401);
  const response = await handler(req("/api/account/projects/7", { cookie: `__Host-trapa_session=${SESSION}` }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls.at(-1), ["get", "101", "7"]);
});

test("lists, creates, updates and deletes projects using only the authenticated owner ID", async () => {
  const { handler, calls } = makeApi();
  const cookie = `__Host-trapa_session=${SESSION}`;
  assert.equal((await handler(req("/api/account/projects", { cookie }))).status, 200);
  assert.equal((await handler(req("/api/account/projects", { method: "POST", cookie, body: { title: "Water", payload: { goal: "Clean" } } }))).status, 201);
  assert.equal((await handler(req("/api/account/projects/7", { method: "PATCH", cookie, body: { title: "Updated", payload: { goal: "Safe" } } }))).status, 200);
  assert.equal((await handler(req("/api/account/projects/7", { method: "DELETE", cookie }))).status, 200);
  assert.deepEqual(calls.filter(call => call[0] !== "revoke").map(call => call[1]), ["101", "101", "101", "101"]);
});

test("one-time sign-in verification sets a Secure HttpOnly host-only cookie and never returns the token", async () => {
  const { handler } = makeApi();
  const response = await handler(req("/api/account/sign-in/verify", { method: "POST", body: { token: TOKEN } }));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("Set-Cookie");
  assert.match(cookie, /^__Host-trapa_session=/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.ok(!JSON.stringify(await response.json()).includes(SESSION));
});

test("sign-in request delivers challenge only to the injected email sender", async () => {
  const { handler, sendMessages } = makeApi();
  const response = await handler(req("/api/account/sign-in/request", { method: "POST", body: { email: "Owner@Example.com" } }));
  assert.equal(response.status, 202);
  assert.equal(sendMessages.length, 1);
  assert.equal(sendMessages[0].email, "owner@example.com");
  assert.equal(sendMessages[0].token, TOKEN);
  assert.ok(!JSON.stringify(await response.json()).includes(TOKEN));
});

test("logout revokes the presented session and clears the cookie", async () => {
  const { handler, calls } = makeApi();
  const response = await handler(req("/api/account/logout", { method: "POST", cookie: `__Host-trapa_session=${SESSION}` }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls[0], ["revoke", SESSION]);
  assert.match(response.headers.get("Set-Cookie"), /Max-Age=0/);
});

test("every account API request is rate limited and fails closed if the limiter fails", async () => {
  const { handler, limits } = makeApi();
  assert.equal((await handler(req("/api/account/me"))).status, 401);
  assert.ok(limits.some(key => key.startsWith("account:api:")));
  const failing = createAccountApi({
    pool, enabled: true, allowedOrigin: ORIGIN,
    rateLimiter: { limit: async () => { throw new Error("offline"); } }
  });
  assert.equal((await failing(req("/api/account/me"))).status, 429);
});

test("rejects malformed JSON and oversized project requests before repository writes", async () => {
  const { handler, calls } = makeApi();
  const malformed = new Request("https://api.trapa.example/api/account/projects", {
    method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", Cookie: `__Host-trapa_session=${SESSION}` }, body: "{"
  });
  assert.equal((await handler(malformed)).status, 400);
  const oversized = new Request("https://api.trapa.example/api/account/projects", {
    method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", Cookie: `__Host-trapa_session=${SESSION}` }, body: JSON.stringify({ title: "x", payload: { data: "x".repeat(75 * 1024) } })
  });
  assert.equal((await handler(oversized)).status, 413);
  assert.equal(calls.length, 0);
});


test("exports only the signed-in owner's data as a no-store attachment", async () => {
  const handler = createAccountApi({
    pool, rateLimiter: { limit: async () => ({ success: true }) },
    enabled: true, allowedOrigin: ORIGIN,
    repository: {
      findActiveAccountSession: async (_pool, token) => token === SESSION ? { userId: "101", email: "owner@example.com" } : null,
      exportAccountData: async (_pool, userId) => ({ id: userId, email: "owner@example.com", projects: [] })
    }
  });
  const denied = await handler(req("/api/account/export"));
  assert.equal(denied.status, 401);
  const response = await handler(req("/api/account/export", { cookie: `__Host-trapa_session=${SESSION}` }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Disposition"), /attachment/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal((await response.json()).account.id, "101");
});

test("account deletion requires authentication and clears the session cookie", async () => {
  const calls = [];
  const handler = createAccountApi({
    pool, rateLimiter: { limit: async () => ({ success: true }) },
    enabled: true, allowedOrigin: ORIGIN,
    repository: {
      findActiveAccountSession: async (_pool, token) => token === SESSION ? { userId: "101", email: "owner@example.com", createdAt: new Date().toISOString() } : null,
      deleteAccountData: async (_pool, userId) => { calls.push(userId); return true; }
    }
  });
  assert.equal((await handler(req("/api/account", { method: "DELETE" }))).status, 401);
  const staleHandler = createAccountApi({
    pool, rateLimiter: { limit: async () => ({ success: true }) }, enabled: true, allowedOrigin: ORIGIN,
    repository: {
      findActiveAccountSession: async () => ({ userId: "101", email: "owner@example.com", createdAt: new Date(Date.now() - 11 * 60 * 1000).toISOString() }),
      deleteAccountData: async () => { throw new Error("must not delete"); }
    }
  });
  const stale = await staleHandler(req("/api/account", { method: "DELETE", cookie: `__Host-trapa_session=${SESSION}` }));
  assert.equal(stale.status, 403);
  const response = await handler(req("/api/account", { method: "DELETE", cookie: `__Host-trapa_session=${SESSION}` }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["101"]);
  assert.match(response.headers.get("Set-Cookie"), /Max-Age=0/);
});


test("account deletion returns a safe service error when session lookup fails", async () => {
  let deleteCalls = 0;
  const handler = createAccountApi({
    pool, rateLimiter: { limit: async () => ({ success: true }) },
    enabled: true, allowedOrigin: ORIGIN,
    repository: {
      findActiveAccountSession: async () => { throw new Error("database unavailable"); },
      deleteAccountData: async () => { deleteCalls += 1; return true; }
    }
  });
  const response = await handler(req("/api/account", {
    method: "DELETE", cookie: `__Host-trapa_session=${SESSION}`
  }));
  assert.equal(response.status, 503);
  assert.equal(deleteCalls, 0);
});

test("account deletion rejects invalid and future session creation timestamps", async () => {
  for (const createdAt of ["not-a-date", new Date(Date.now() + 60_000).toISOString()]) {
    let deleteCalls = 0;
    const handler = createAccountApi({
      pool, rateLimiter: { limit: async () => ({ success: true }) },
      enabled: true, allowedOrigin: ORIGIN,
      repository: {
        findActiveAccountSession: async () => ({ userId: "101", email: "owner@example.com", createdAt }),
        deleteAccountData: async () => { deleteCalls += 1; return true; }
      }
    });
    const response = await handler(req("/api/account", {
      method: "DELETE", cookie: `__Host-trapa_session=${SESSION}`
    }));
    assert.equal(response.status, 403);
    assert.equal(deleteCalls, 0);
  }
});


test("project write routes return a controlled service error when session lookup fails", async () => {
  const cookie = `__Host-trapa_session=${SESSION}`;
  const routes = [
    { path: "/api/account/projects", method: "POST", body: { title: "Water", payload: {} } },
    { path: "/api/account/projects/7", method: "PATCH", body: { title: "Water", payload: {} } },
    { path: "/api/account/projects/7", method: "DELETE" }
  ];
  for (const route of routes) {
    const { handler } = makeApi({
      repository: {
        findActiveAccountSession: async () => { throw new Error("database unavailable"); }
      }
    });
    const response = await handler(req(route.path, { ...route, cookie }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Account service is temporarily unavailable." });
  }
});
