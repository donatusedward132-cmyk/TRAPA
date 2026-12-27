import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const origin = "https://donatusedward132-cmyk.github.io";
const androidOrigin = "https://localhost";
const originalFetch = globalThis.fetch;
const testEnv = { TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) } };

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("founder financial API never exposes data without an authenticated session", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/founder/summary"), {
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_SESSION_SECRET: "x".repeat(40)
  });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Founder sign-in required/);
});

test("authorised GitHub founder can sign in and reach the private status dashboard", async () => {
  const env = {
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
  };
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  assert.equal(login.status, 302);
  const authorizeUrl = new URL(login.headers.get("Location"));
  assert.equal(authorizeUrl.hostname, "github.com");
  assert.equal(authorizeUrl.searchParams.get("client_id"), "test-client");
  const stateCookie = login.headers.get("Set-Cookie").split(";")[0];

  globalThis.fetch = async (url) => {
    if (String(url).includes("/login/oauth/access_token")) {
      return new Response(JSON.stringify({ access_token: "short-lived-test-token" }), { status: 200 });
    }
    if (String(url) === "https://api.github.com/user") {
      return new Response(JSON.stringify({ login: "donatusedward132-cmyk" }), { status: 200 });
    }
    throw new Error("Unexpected OAuth request");
  };

  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state"));
  const callback = await worker.fetch(new Request(callbackUrl, { headers: { Cookie: stateCookie } }), env);
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get("Location"), "/founder");
  const cookies = callback.headers.getSetCookie();
  const founderCookie = cookies.find(cookie => cookie.startsWith("__Host-trapa_founder=")).split(";")[0];

  const dashboard = await worker.fetch(new Request("https://trapa-api.example/founder", {
    headers: { Cookie: founderCookie }
  }), env);
  assert.equal(dashboard.status, 200);
  const dashboardHtml = await dashboard.text();
  assert.match(dashboardHtml, /Payments not connected/);
  assert.match(dashboardHtml, /Founder earnings/);
  assert.match(dashboardHtml, /GBP \(£\), EUR \(€\) and USD \(\$\)/);
  assert.match(dashboardHtml, /ZAR \(R\)/);
  assert.match(dashboardHtml, /Not connected/);
  assert.doesNotMatch(dashboardHtml, /R0\.00/);
  assert.match(dashboardHtml, /will never invent sales, balances or withdrawals/);
});

test("founder OAuth rejects oversized GitHub token responses safely", async () => {
  const env = {
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
  };
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  const authorizeUrl = new URL(login.headers.get("Location"));
  const stateCookie = login.headers.get("Set-Cookie").split(";")[0];

  globalThis.fetch = async () => new Response(JSON.stringify({ access_token: "x".repeat(70000) }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });

  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state"));
  const callback = await worker.fetch(new Request(callbackUrl, { headers: { Cookie: stateCookie } }), env);
  assert.equal(callback.status, 502);
  assert.match(await callback.text(), /temporarily unavailable/);
  assert.equal(callback.headers.get("Set-Cookie").includes("Max-Age=0"), true);
});

test("founder OAuth rejects oversized GitHub user-profile responses safely", async () => {
  const env = {
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
  };
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  const authorizeUrl = new URL(login.headers.get("Location"));
  const stateCookie = login.headers.get("Set-Cookie").split(";")[0];

  globalThis.fetch = async (url) => {
    if (String(url).includes("/login/oauth/access_token")) {
      return new Response(JSON.stringify({ access_token: "short-lived-test-token" }), { status: 200 });
    }
    if (String(url) === "https://api.github.com/user") {
      return new Response(JSON.stringify({ login: "x".repeat(70000) }), { status: 200 });
    }
    throw new Error("Unexpected OAuth request");
  };

  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state"));
  const callback = await worker.fetch(new Request(callbackUrl, { headers: { Cookie: stateCookie } }), env);
  assert.equal(callback.status, 502);
  assert.match(await callback.text(), /temporarily unavailable/);
  assert.equal(callback.headers.get("Set-Cookie").includes("Max-Age=0"), true);
});


test("retired problem-solving endpoint stays disabled even when legacy AI keys are supplied", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), {
    OPENAI_API_KEY: "must-not-be-used",
    OPENAI_MODEL: "test-model",
    GROQ_API_KEY: "must-not-be-used",
    GEMINI_API_KEY: "must-not-be-used"
  });
  assert.equal(response.status, 410);
  assert.match((await response.json()).error, /retired/);
});

test("health response no longer reports or depends on AI provider configuration", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), {
    OPENAI_API_KEY: "must-not-be-used",
    GROQ_API_KEY: "must-not-be-used"
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "online");
  assert.equal(Object.hasOwn(body, "aiConfigured"), false);
});

test("rejects browser requests from an unapproved origin", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: "https://untrusted.example" }
  }), {});
  assert.equal(response.status, 403);
});

test("allows the Capacitor Android WebView origin", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: androidOrigin }
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), androidOrigin);
});

test("rejects unapproved origins that imitate the Android app", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: "https://localhost.attacker.example" }
  }), {});
  assert.equal(response.status, 403);
});

test("preflight request returns CORS policy for the TRAPA website", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "OPTIONS",
    headers: { Origin: origin }
  }), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.match(response.headers.get("Access-Control-Allow-Methods") || "", /\bPUT\b/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("unknown paths and unsupported methods are rejected", async () => {
  const unknownPath = await worker.fetch(new Request("https://trapa-api.example/private", {
    headers: { Origin: origin }
  }), testEnv);
  assert.equal(unknownPath.status, 404);

  const wrongMethod = await worker.fetch(new Request("https://trapa-api.example/api/unknown", {
    method: "GET",
    headers: { Origin: origin }
  }), testEnv);
  assert.equal(wrongMethod.status, 404);
});

test("requests without a browser Origin header do not receive permissive CORS access", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health"), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "null");
});

test("allows the Capacitor custom-scheme origin", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: "capacitor://localhost" }
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "capacitor://localhost");
});


test("early-access registration stays closed until a verified removal process is ready", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: true })
  }), {
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("Database must not be called while signup is closed"); } }
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /temporarily closed/);
});

test("early-access registration rejects oversized request bodies before parsing", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: true, extra: "x".repeat(13000) })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("Database must not be called for oversized input"); } }
  });

  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too large/);
});

test("early-access registration requires explicit consent", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: false })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("Database should not be called"); } }
  });

  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Consent is required/);
});


test("health route confirms the database can answer a read-only query", async () => {
  let query;
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), {
    TRAPA_DB_POOL: { query: async (sql) => { query = sql; return { rows: [{ "?column?": 1 }] }; } }
  });
  assert.equal(response.status, 200);
  assert.equal(query, "SELECT 1");
  assert.equal((await response.json()).database, "connected");
});

test("early-access registration enforces the streamed body limit without Content-Length", async () => {
  const oversized = JSON.stringify({ email: "person@example.com", consent: true, extra: "x".repeat(13000) });
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(oversized));
      controller.close();
    }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: stream,
    duplex: "half"
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("Database must not be called for oversized input"); } }
  });

  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too large/);
});

test("founder subscriber records require an authenticated founder before database access", async () => {
  let queryCount = 0;
  const env = {
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_SESSION_SECRET: "x".repeat(40),
    TRAPA_DB_POOL: { query: async () => { queryCount += 1; throw new Error("must not query"); } }
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/founder/subscribers"), env);
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Founder sign-in required/);
  assert.equal(queryCount, 0);
});
