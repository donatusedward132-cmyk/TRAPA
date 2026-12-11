import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const env = {
  GITHUB_CLIENT_ID: "test-client",
  GITHUB_CLIENT_SECRET: "test-secret",
  TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
  TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
};

async function startLogin() {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  assert.equal(response.status, 302);
  return {
    state: new URL(response.headers.get("Location")).searchParams.get("state"),
    cookie: response.headers.get("Set-Cookie").split(";")[0]
  };
}

test("founder OAuth callback rejects a state mismatch before contacting GitHub", async () => {
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("GitHub must not be contacted for an invalid state");
  };
  const login = await startLogin();
  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", "attacker-controlled-state");

  const response = await worker.fetch(new Request(callbackUrl, {
    headers: { Cookie: login.cookie }
  }), env);

  assert.equal(response.status, 400);
  assert.equal(externalCalls, 0);
  assert.match(response.headers.get("Set-Cookie"), /Max-Age=0/);
});

test("founder OAuth callback rejects a GitHub account outside the founder allowlist", async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes("/login/oauth/access_token")) {
      return new Response(JSON.stringify({ access_token: "short-lived-test-token" }), { status: 200 });
    }
    if (String(url) === "https://api.github.com/user") {
      return new Response(JSON.stringify({ login: "someone-else" }), { status: 200 });
    }
    throw new Error("Unexpected OAuth request");
  };

  const login = await startLogin();
  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", login.state);

  const response = await worker.fetch(new Request(callbackUrl, {
    headers: { Cookie: login.cookie }
  }), env);

  assert.equal(response.status, 403);
  assert.match(await response.text(), /not authorised/);
  const clearedCookies = response.headers.getSetCookie();
  assert.ok(clearedCookies.some(cookie => cookie.includes("__Host-trapa_oauth_state=") && cookie.includes("Max-Age=0")));
  assert.equal(clearedCookies.some(cookie => cookie.startsWith("__Host-trapa_founder=")), false);
});
