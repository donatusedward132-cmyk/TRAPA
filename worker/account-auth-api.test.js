import test from "node:test";
import assert from "node:assert/strict";
import { handleAccountAuthRequest } from "./account-auth-api.js";

const token = "A".repeat(43);
function request(method = "GET", cookie = "") {
  return new Request("https://trapa.example/api/account/session", {
    method,
    headers: cookie ? { Cookie: cookie } : {}
  });
}
const pool = { async query() { return { rows: [], rowCount: 0 }; } };

test("session endpoint reports signed out without a session cookie", async () => {
  const result = await handleAccountAuthRequest(request(), { TRAPA_DB_POOL: pool });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { signedIn: false });
});

test("session endpoint exposes only the authenticated email, not token data", async () => {
  const result = await handleAccountAuthRequest(request("GET", "__Host-trapa_session=" + token), {
    TRAPA_DB_POOL: pool
  }, { findSession: async (_pool, received) => ({ userId: "42", email: "seller@example.com", sessionToken: received }) });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { signedIn: true, email: "seller@example.com" });
});

test("duplicate session cookies are rejected", async () => {
  const cookie = "__Host-trapa_session=" + token + "; __Host-trapa_session=" + token;
  const result = await handleAccountAuthRequest(request("GET", cookie), { TRAPA_DB_POOL: pool }, {
    findSession: async () => { throw new Error("must not look up duplicate cookies"); }
  });
  assert.deepEqual(await result.json(), { signedIn: false });
});

test("logout revokes the token and expires the host-only secure cookie", async () => {
  let revoked = null;
  const result = await handleAccountAuthRequest(request("POST", "__Host-trapa_session=" + token), {
    TRAPA_DB_POOL: pool
  }, { revokeSession: async (_pool, received) => { revoked = received; return true; } });
  assert.equal(result.status, 200);
  assert.equal(revoked, token);
  assert.match(result.headers.get("Set-Cookie"), /Path=\//);
  assert.match(result.headers.get("Set-Cookie"), /HttpOnly/);
  assert.match(result.headers.get("Set-Cookie"), /Secure/);
  assert.match(result.headers.get("Set-Cookie"), /SameSite=Lax/);
  assert.match(result.headers.get("Set-Cookie"), /Max-Age=0/);
});

test("unsupported account paths and methods are left to the main router", async () => {
  const wrongPath = new Request("https://trapa.example/api/account/other");
  assert.equal(await handleAccountAuthRequest(wrongPath, {}), null);
  const wrongMethod = new Request("https://trapa.example/api/account/session", { method: "DELETE" });
  assert.equal(await handleAccountAuthRequest(wrongMethod, {}), null);
});
