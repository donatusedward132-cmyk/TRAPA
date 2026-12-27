import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const origin = "https://donatusedward132-cmyk.github.io";
const androidOrigin = "https://localhost";
const originalFetch = globalThis.fetch;
const testEnv = { OPENAI_API_KEY: "test", OPENAI_MODEL: "test-model", TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) } };

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("founder dashboard stays unavailable until private OAuth settings are configured", async () => {
  const page = await worker.fetch(new Request("https://trapa-api.example/founder"), {});
  assert.equal(page.status, 503);
  assert.match(await page.text(), /Private sign-in is being configured/);
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), {});
  assert.equal(login.status, 503);
});

test("founder subscriber endpoint is no longer exposed", async () => {
  let databaseCalled = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/founder/subscribers"), {
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_SESSION_SECRET: "x".repeat(40),
    TRAPA_DB_POOL: { query: async () => { databaseCalled = true; throw new Error("Subscriber data must never be queried"); } }
  });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Founder sign-in required/);
  assert.equal(databaseCalled, false);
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
  assert.match(dashboardHtml, /Payments are not connected/);
  assert.match(dashboardHtml, /Notifications/);
  assert.match(dashboardHtml, /No payment notifications yet/);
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

test("health route reports configuration without exposing secrets", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), { OPENAI_API_KEY: "private-test-key", OPENAI_MODEL: "test-model" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "online");
  assert.equal(body.aiConfigured, true);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(JSON.stringify(body).includes("private-test-key"), false);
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

test("configured HTTPS website origin receives credentials only on an exact match", async () => {
  const webOrigin = "https://www.trapa.market";
  const env = { TRAPA_WEB_ORIGIN: webOrigin };
  const preflight = await worker.fetch(new Request("https://trapa-api.example/api/account/me", {
    method: "OPTIONS",
    headers: { Origin: webOrigin }
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), webOrigin);
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), "true");

  const successfulResponse = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: webOrigin }
  }), env);
  assert.equal(successfulResponse.status, 200);
  assert.equal(successfulResponse.headers.get("Access-Control-Allow-Origin"), webOrigin);
  assert.equal(successfulResponse.headers.get("Access-Control-Allow-Credentials"), "true");

  const attacker = await worker.fetch(new Request("https://trapa-api.example/api/account/me", {
    headers: { Origin: "https://www.trapa.market.attacker.example" }
  }), env);
  assert.equal(attacker.status, 403);
});


test("seller account mutations require the exact configured website origin", async () => {
  const endpoint = "https://trapa-api.example/api/account/logout";
  const blockedWithoutOrigin = await worker.fetch(new Request(endpoint, { method: "POST" }), {});
  assert.equal(blockedWithoutOrigin.status, 403);

  const blockedLegacyOrigin = await worker.fetch(new Request(endpoint, {
    method: "POST",
    headers: { Origin: origin }
  }), {});
  assert.equal(blockedLegacyOrigin.status, 403);

  const webOrigin = "https://www.trapa.market";
  const accepted = await worker.fetch(new Request(endpoint, {
    method: "POST",
    headers: { Origin: webOrigin }
  }), { TRAPA_WEB_ORIGIN: webOrigin });
  assert.equal(accepted.status, 204);
  assert.match(accepted.headers.get("Set-Cookie"), /Max-Age=0/);
});

test("legacy preview origins do not receive credentialed CORS", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: "https://donatusedward132-cmyk.github.io" }
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://donatusedward132-cmyk.github.io");
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), null);
});

test("custom website CORS rejects insecure or non-origin configuration", async () => {
  for (const configured of ["http://www.trapa.market", "https://www.trapa.market/path", "https://user:pass@www.trapa.market"]) {
    const response = await worker.fetch(new Request("https://trapa-api.example/health", {
      headers: { Origin: "https://www.trapa.market" }
    }), { TRAPA_WEB_ORIGIN: configured });
    assert.equal(response.status, 403);
  }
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
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("AI route returns a safe configuration error when secrets are missing", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "Unsafe road crossing" })
  }), { TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) } });
  assert.equal(response.status, 503);
});

test("AI route rejects malformed JSON", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{not-json"
  }), testEnv);
  assert.equal(response.status, 400);
});

test("AI route validates required problem text", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "   " })
  }), testEnv);
  assert.equal(response.status, 400);
});

test("AI route calls the provider server-side and returns preliminary answer", async () => {
  let providerRequest;
  globalThis.fetch = async (url, options) => {
    providerRequest = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ output_text: "Start by mapping the crossing risks." }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      area: "Road safety",
      problem: "People struggle to cross a busy road.",
      people: "Pedestrians",
      place: "A local town",
      goal: "Safer crossings",
      sources: "City transport report, 2025: reported crossing complaints (not independently checked)",
      constraints: "Limited budget"
    })
  }), { ...testEnv, OPENAI_API_KEY: "server-only-secret" });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /mapping the crossing risks/);
  assert.equal(body.researched, false);
  assert.equal(providerRequest.url, "https://api.openai.com/v1/responses");
  assert.equal(providerRequest.options.headers.Authorization, "Bearer server-only-secret");
  assert.equal(providerRequest.body.model, "test-model");
  assert.ok(providerRequest.body.instructions);
  assert.ok(providerRequest.body.instructions.includes("\n\n"));
  assert.match(providerRequest.body.instructions, /Never invent statistics, studies, experts, links, quotations, or citations/);
  assert.match(providerRequest.body.instructions, /no external sources were checked/);
  assert.match(providerRequest.body.instructions, /decision matrix/);
  assert.match(providerRequest.body.instructions, /Recommended next steps/);
  assert.match(providerRequest.body.instructions, /lower-cost or lower-complexity option/);
  assert.match(providerRequest.body.instructions, /Never rank an option because it benefits TRAPA/);
  assert.match(providerRequest.body.instructions, /Name a specific organisation, expert, product, or provider only if/);
  assert.equal(providerRequest.body.instructions.includes("\\n\\n"), false);
  assert.ok(providerRequest.body.input.includes("busy road"));
  assert.ok(providerRequest.body.input.includes("City transport report, 2025"));
  assert.match(providerRequest.body.instructions, /distinguish what each source actually supports/);
});


test("AI route blocks requests when the rate limit is exceeded", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), {
    ...testEnv,
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: false }) }
  });
  assert.equal(response.status, 429);
});

test("AI route rejects oversized requests", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "x".repeat(13000) })
  }), testEnv);
  assert.equal(response.status, 413);
});


test("AI route fails closed when rate limiting is not configured", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), { OPENAI_API_KEY: "test", OPENAI_MODEL: "test-model" });
  assert.equal(response.status, 503);
});

test("AI route fails closed when the rate limiter throws", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), {
    ...testEnv,
    TRAPA_RATE_LIMITER: { limit: async () => { throw new Error("limiter unavailable"); } }
  });
  assert.equal(response.status, 503);
});

test("AI route rejects non-JSON content types", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "text/plain" },
    body: "problem"
  }), testEnv);
  assert.equal(response.status, 415);
});

test("AI route returns a safe error when the provider request fails", async () => {
  globalThis.fetch = async () => { throw new Error("provider unavailable"); };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.error, "The AI service could not complete this request. Please try again later.");
});


test("health route reports AI as unconfigured when private settings are missing", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.aiConfigured, false);
  assert.equal(JSON.stringify(body).includes("OPENAI_API_KEY"), false);
});

test("AI route returns a safe error when the provider rejects the request", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "private provider detail" } }), {
    status: 429,
    headers: { "Content-Type": "application/json" }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.error, "TRAPA AI is temporarily unavailable because no configured AI provider has available API credits or capacity. Please try again later.");
  assert.equal(JSON.stringify(body).includes("private provider detail"), false);
});

test("AI route explains exhausted provider credits without exposing private details", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { type: "insufficient_quota", code: "credit_balance_exhausted", message: "private billing detail" }
  }), { status: 429, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);

  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /available API credits or capacity/);
  assert.equal(JSON.stringify(body).includes("private billing detail"), false);
});

test("AI route supports provider responses without the convenience output_text field", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    output: [{ content: [{ type: "output_text", text: "Compare the available options first." }] }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.answer, "Compare the available options first.");
});


test("AI route falls back to the next configured provider when the first provider is rate limited", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes("api.groq.com")) {
      return new Response(JSON.stringify({ error: { code: "rate_limit_exceeded" } }), {
        status: 429, headers: { "Content-Type": "application/json" }
      });
    }
    if (String(url) === "https://api.openai.com/v1/responses") {
      return new Response(JSON.stringify({ output_text: "Use a low-cost pilot and measure results." }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected provider URL");
  };

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample community water problem" })
  }), { ...testEnv, GROQ_API_KEY: "groq-test-key" });

  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /low-cost pilot/);
  assert.deepEqual(calls, [
    "https://api.groq.com/openai/v1/chat/completions",
    "https://api.openai.com/v1/responses"
  ]);
});

test("unknown paths and unsupported methods are rejected", async () => {
  const unknownPath = await worker.fetch(new Request("https://trapa-api.example/private", {
    headers: { Origin: origin }
  }), testEnv);
  assert.equal(unknownPath.status, 404);

  const wrongMethod = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "GET",
    headers: { Origin: origin }
  }), testEnv);
  assert.equal(wrongMethod.status, 404);
});

test("AI route rejects non-text fields and fields that exceed the limit", async () => {
  const nonText = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem", people: ["not", "text"] })
  }), testEnv);
  assert.equal(nonText.status, 400);

  const tooLong = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem", goal: "x".repeat(3001) })
  }), testEnv);
  assert.equal(tooLong.status, 400);
});

test("AI route does not return provider details when the provider response is malformed", async () => {
  globalThis.fetch = async () => new Response("not-json", { status: 200 });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.error, "TRAPA received an empty response. Please try again.");
});


test("successful AI responses include no-cache and browser safety headers", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    output_text: "Begin with a small, safe observation."
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});

test("requests without a browser Origin header do not receive permissive CORS access", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health"), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "null");
});

test("AI route accepts JSON with a charset parameter", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.notEqual(response.status, 415);
});

test("AI route rejects lookalike JSON content types", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/jsonp" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 415);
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

test("early-access registration accepts a valid email with explicit consent", async () => {
  const queries = [];
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: true })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: {
      query: async (sql, params) => {
        queries.push({ sql, params });
        if (sql.includes("INSERT INTO trapa_early_access")) return { rowCount: 1, rows: [{ id: 1 }] };
        return { rowCount: 0, rows: [] };
      }
    }
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { accepted: true, alreadyRegistered: false });
  assert.deepEqual(queries.find(item => item.params)?.params, ["person@example.com"]);
});

test("early-access registration rejects malformed email addresses", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email", consent: true })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("Database should not be called"); } }
  });

  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid email address/);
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

test("health route reports an unavailable database without exposing its error", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), {
    TRAPA_DB_POOL: { query: async () => { throw new Error("private database detail"); } }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.database, "unavailable");
  assert.equal(JSON.stringify(body).includes("private database detail"), false);
});


test("early-access registration safely reports an existing email without creating a duplicate", async () => {
  const inserts = [];
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: true })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: {
      query: async (sql, params) => {
        if (sql.includes("INSERT INTO trapa_early_access")) {
          inserts.push({ sql, params });
          return { rowCount: 0, rows: [] };
        }
        return { rowCount: 0, rows: [] };
      }
    }
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { accepted: true, alreadyRegistered: true });
  assert.equal(inserts.length, 1);
  assert.match(inserts[0].sql, /ON CONFLICT \(email\) DO NOTHING/);
});

test("early-access registration returns a safe service error when database saving fails", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/early-access", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com", consent: true })
  }), {
    TRAPA_EARLY_ACCESS_ENABLED: "true",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: {
      query: async (sql) => {
        if (sql.includes("INSERT INTO trapa_early_access")) throw new Error("private database failure detail");
        return { rowCount: 0, rows: [] };
      }
    }
  });

  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /could not save your registration/);
  assert.equal(JSON.stringify(body).includes("private database failure detail"), false);
});

test("AI route uses Gemini when a Gemini API key is configured", async () => {
  let providerRequest;
  globalThis.fetch = async (url, options) => {
    providerRequest = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "First, consult residents and map the problem safely." }] } }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A community needs safer walking routes after dark." })
  }), {
    GEMINI_API_KEY: "server-only-gemini-test-key",
    GEMINI_MODEL: "gemini-test-model",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /consult residents/);
  assert.equal(body.researched, false);
  assert.equal(providerRequest.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent");
  assert.equal(providerRequest.options.headers["x-goog-api-key"], "server-only-gemini-test-key");
  assert.ok(providerRequest.body.systemInstruction.parts[0].text.includes("Never invent statistics"));
});

test("Gemini usage limits return a safe unavailable response", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { status: "RESOURCE_EXHAUSTED", message: "private quota details" }
  }), { status: 429, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), {
    GEMINI_API_KEY: "server-only-gemini-test-key",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });

  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /available API credits or capacity/);
  assert.equal(JSON.stringify(body).includes("private quota details"), false);
});


test("health route reports AI configured when a Groq key is present", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", { headers: { Origin: origin } }), { GROQ_API_KEY: "private-groq-test-key" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.aiConfigured, true);
  assert.equal(JSON.stringify(body).includes("private-groq-test-key"), false);
});

test("AI route uses Groq server-side when a Groq key is configured", async () => {
  let providerRequest;
  globalThis.fetch = async (url, options) => {
    providerRequest = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ choices: [{ message: { content: "Compare the practical options before choosing a prototype." } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ area: "Clean water", problem: "A community needs safer drinking water." })
  }), { ...testEnv, GROQ_API_KEY: "server-only-groq-secret", GROQ_MODEL: "openai/gpt-oss-20b" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /practical options/);
  assert.equal(body.researched, false);
  assert.equal(providerRequest.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(providerRequest.options.headers.Authorization, "Bearer server-only-groq-secret");
  assert.equal(providerRequest.body.model, "openai/gpt-oss-20b");
  assert.equal(providerRequest.body.messages[0].role, "system");
  assert.match(providerRequest.body.messages[0].content, /Never invent statistics/);
  assert.ok(providerRequest.body.messages[1].content.includes("safer drinking water"));
});


test("Groq rate limits return a safe temporary-unavailable response", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { message: "private rate-limit details", type: "rate_limit_error" }
  }), { status: 429, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A community needs safer drinking water." })
  }), { ...testEnv, GROQ_API_KEY: "server-only-groq-secret" });

  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /available API credits or capacity/);
  assert.equal(JSON.stringify(body).includes("private rate-limit details"), false);
  assert.equal(JSON.stringify(body).includes("server-only-groq-secret"), false);
});

test("Groq empty or malformed successful responses are rejected safely", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: "" } }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A community needs safer drinking water." })
  }), { ...testEnv, GROQ_API_KEY: "server-only-groq-secret" });

  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /empty response/);
});


test("AI provider fallback continues from Groq failure to Gemini success", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(String(url));
    if (String(url).includes("api.groq.com")) {
      return new Response(JSON.stringify({ error: { message: "private Groq quota detail" } }), {
        status: 429,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: "Start by consulting affected residents and checking official local guidance." }] } }]
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected provider request");
  };

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A community wants safer public spaces." })
  }), {
    GROQ_API_KEY: "private-groq-test-key",
    GEMINI_API_KEY: "private-gemini-test-key",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /consulting affected residents/);
  assert.equal(body.researched, false);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /api.groq.com/);
  assert.match(calls[1], /generativelanguage.googleapis.com/);
  assert.equal(JSON.stringify(body).includes("private Groq quota detail"), false);
  assert.equal(JSON.stringify(body).includes("private-groq-test-key"), false);
});

test("AI route rejects an empty problem before calling any provider", async () => {
  let providerCalled = false;
  globalThis.fetch = async () => {
    providerCalled = true;
    throw new Error("Provider must not be called for an invalid brief");
  };

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "   " })
  }), { ...testEnv, GROQ_API_KEY: "private-groq-test-key" });

  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Describe the problem/);
  assert.equal(providerCalled, false);
});

test("AI route enforces the body limit when Content-Length is absent", async () => {
  const oversized = JSON.stringify({ problem: "x".repeat(13000) });
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(oversized));
      controller.close();
    }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: stream,
    duplex: "half"
  }), { ...testEnv, GROQ_API_KEY: "private-test-key" });

  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too large/);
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

test("AI route bounds unusually large provider answers before returning them", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: "A".repeat(20000) } }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ area: "Home safety", problem: "How can a home reduce avoidable safety risks?" })
  }), { ...testEnv, GROQ_API_KEY: "private-test-key" });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.answer.length, 12000);
  assert.equal(body.answer.includes("private-test-key"), false);
});



test("AI route rejects oversized provider response bodies before JSON parsing", async () => {
  let cancelled = false;
  const payload = JSON.stringify({ output_text: "x".repeat(300000) });
  globalThis.fetch = async () => new Response(payload, {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "A sample problem" })
  }), testEnv);
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.error, "TRAPA received an empty response. Please try again.");
  assert.equal(JSON.stringify(body).includes("x".repeat(100)), false);
});


test("founder OAuth token exchange timeout fails closed and clears OAuth state", async () => {
  const env = {
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
  };
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  const authorizeUrl = new URL(login.headers.get("Location"));
  const stateCookie = login.headers.get("Set-Cookie").split(";")[0];

  globalThis.fetch = async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.signal.aborted, false);
    throw new DOMException("The operation timed out", "TimeoutError");
  };

  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state"));
  const callback = await worker.fetch(new Request(callbackUrl, { headers: { Cookie: stateCookie } }), env);

  assert.equal(callback.status, 502);
  assert.match(await callback.text(), /temporarily unavailable/);
  assert.equal(callback.headers.get("Set-Cookie").includes("Max-Age=0"), true);
  assert.equal(callback.headers.get("Set-Cookie").includes("__Host-trapa_founder="), false);
});

test("founder OAuth profile timeout fails closed and clears OAuth state", async () => {
  const env = {
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    TRAPA_FOUNDER_GITHUB_LOGIN: "donatusedward132-cmyk",
    TRAPA_SESSION_SECRET: "a-random-test-session-secret-that-is-long-enough"
  };
  const login = await worker.fetch(new Request("https://trapa-api.example/api/founder/login"), env);
  const authorizeUrl = new URL(login.headers.get("Location"));
  const stateCookie = login.headers.get("Set-Cookie").split(";")[0];

  globalThis.fetch = async (url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.signal.aborted, false);
    if (String(url).includes("/login/oauth/access_token")) {
      return new Response(JSON.stringify({ access_token: "short-lived-test-token" }), { status: 200 });
    }
    throw new DOMException("The operation timed out", "TimeoutError");
  };

  const callbackUrl = new URL("https://trapa-api.example/api/founder/callback");
  callbackUrl.searchParams.set("code", "test-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state"));
  const callback = await worker.fetch(new Request(callbackUrl, { headers: { Cookie: stateCookie } }), env);

  assert.equal(callback.status, 502);
  assert.match(await callback.text(), /temporarily unavailable/);
  assert.equal(callback.headers.get("Set-Cookie").includes("Max-Age=0"), true);
  assert.equal(callback.headers.get("Set-Cookie").includes("__Host-trapa_founder="), false);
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


test("public marketplace search returns only published storefront records", async () => {
  const queries = [];
  const response = await worker.fetch(new Request("https://trapa-api.example/api/marketplace/stores?q=perfume&country=ZA&category=Beauty", {
    headers: { Origin: origin }
  }), {
    TRAPA_RATE_LIMITER: { limit: async ({ key }) => { assert.equal(key, "marketplace:unknown"); return { success: true }; } },
    TRAPA_DB_POOL: { query: async (sql, params) => {
      queries.push({ sql, params });
      return { rows: [{ id: "5", slug: "sample-store", business_name: "Sample Store" }] };
    } }
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).stores[0].slug, "sample-store");
  assert.match(queries[0].sql, /b\.status = 'published'/);
  assert.deepEqual(queries[0].params, ["perfume", "ZA", "Beauty"]);
});

test("public marketplace storefront route returns a published store and its published listings", async () => {
  const queries = [];
  const response = await worker.fetch(new Request("https://trapa-api.example/api/marketplace/stores/sample-store", {
    headers: { Origin: origin }
  }), {
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async sql => {
      queries.push(sql);
      return sql.includes("FROM trapa_businesses")
        ? { rows: [{ id: "5", slug: "sample-store", business_name: "Sample Store" }] }
        : { rows: [{ id: "9", title: "Perfume" }] };
    } }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.store.slug, "sample-store");
  assert.equal(body.store.listings[0].title, "Perfume");
  assert.match(queries[0], /status = 'published'/);
  assert.match(queries[1], /status = 'published'/);
});

test("public marketplace search fails closed when storage or rate limiting is unavailable", async () => {
  const noDatabase = await worker.fetch(new Request("https://trapa-api.example/api/marketplace/stores", {
    headers: { Origin: origin }
  }), {});
  assert.equal(noDatabase.status, 503);
  const noLimiter = await worker.fetch(new Request("https://trapa-api.example/api/marketplace/stores", {
    headers: { Origin: origin }
  }), { TRAPA_DB_POOL: { query: async () => ({ rows: [] }) } });
  assert.equal(noLimiter.status, 503);
});

test("public marketplace search does not reveal database errors", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/marketplace/stores", {
    headers: { Origin: origin }
  }), {
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRAPA_DB_POOL: { query: async () => { throw new Error("private database detail"); } }
  });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /could not be loaded/);
  assert.equal(JSON.stringify(body).includes("private database detail"), false);
});


test("seller account and storefront routes require a verified email session", async () => {
  const paths = [
    ["GET", "/api/account/me"],
    ["GET", "/api/account/stores"],
    ["POST", "/api/account/stores"],
    ["POST", "/api/account/stores/7/listings"],
    ["POST", "/api/account/stores/7/publish"],
    ["POST", "/api/account/stores/7/listings/9/publish"]
  ];
  for (const [method, path] of paths) {
    const response = await worker.fetch(new Request("https://trapa-api.example" + path, {
      method,
      headers: { Origin: origin, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) },
      ...(method === "POST" ? { body: "{}" } : {})
    }), {});
    const originCheckedFirst = method === "POST" && path !== "/api/account/stores";
    assert.equal(response.status, originCheckedFirst ? 403 : 401, path);
  }
});

test("account verification refuses to consume a sign-in link before the website origin is configured", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify?token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("must not connect"); } }
  });
  assert.equal(response.status, 503);
  assert.equal(databaseTouched, false);
  assert.match((await response.json()).error, /website domain is configured/);
});

test("opening a seller sign-in link does not consume it before a person confirms", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify?token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("GET must not consume the token"); } },
    TRAPA_WEB_ORIGIN: "https://www.trapa.market"
  });
  assert.equal(response.status, 200);
  assert.equal(databaseTouched, false);
  assert.match(response.headers.get("Content-Security-Policy"), /form-action 'self'/);
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  const html = await response.text();
  assert.match(html, /Continue to TRAPA/);
  assert.match(html, /method='post'/);
});

test("seller sign-in is consumed only after same-origin POST confirmation", async () => {
  const pool = {
    async query() { return { rows: [], rowCount: 0 }; },
    async connect() {
      return {
        async query(sql) {
          if (sql.startsWith("SELECT id, user_id")) return { rows: [{ id: "7", user_id: "42" }], rowCount: 1 };
          if (sql.startsWith("UPDATE trapa_auth_challenges")) return { rows: [{ id: "7" }], rowCount: 1 };
          return { rows: [], rowCount: 1 };
        },
        release() {}
      };
    }
  };
  const webOrigin = "https://www.trapa.market";
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify", {
    method: "POST",
    headers: {
      Origin: "https://trapa-api.example",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ token: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" })
  }), { TRAPA_DB_POOL: pool, TRAPA_WEB_ORIGIN: webOrigin });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), webOrigin + "/studio/");
  assert.match(response.headers.get("Set-Cookie"), /__Host-trapa_session=/);
  assert.match(response.headers.get("Set-Cookie"), /HttpOnly/);
  assert.match(response.headers.get("Set-Cookie"), /Secure/);
});

test("seller sign-in confirmation rejects cross-origin POST requests", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify", {
    method: "POST",
    headers: {
      Origin: "https://attacker.example",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ token: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("must not connect"); } },
    TRAPA_WEB_ORIGIN: "https://www.trapa.market"
  });
  assert.equal(response.status, 403);
  assert.equal(databaseTouched, false);
});

test("email sign-in fails closed until a mail provider and database are configured", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com" })
  }), {});
  assert.equal(response.status, 503);
});

test("email sign-in uses a one-time emailed link and never returns its token to the browser", async () => {
  let emailRequest;
  const calls = [];
  const pool = {
    async connect() {
      return {
        async query(sql, params = []) {
          calls.push({ sql, params });
          return sql.includes("INSERT INTO trapa_users")
            ? { rows: [{ id: "42" }], rowCount: 1 }
            : { rows: [], rowCount: 1 };
        },
        release() {}
      };
    },
    async query() { return { rows: [], rowCount: 0 }; }
  };
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    emailRequest = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ id: "email-test-id" }), { status: 200 });
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: " Person@Example.COM " })
  }), {
    TRAPA_DB_POOL: pool,
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    RESEND_API_KEY: "server-only-test-key",
    TRAPA_EMAIL_FROM: "TRAPA <login@example.com>"
  });
  assert.equal(response.status, 202);
  const body = await response.json();
  assert.equal(body.accepted, true);
  assert.equal(JSON.stringify(body).includes("token"), false);
  assert.equal(emailRequest.body.to[0], "person@example.com");
  assert.match(emailRequest.body.text, /\/api\/account\/verify\?token=[A-Za-z0-9_-]{43}/);
  assert.equal(emailRequest.options.headers.Authorization, "Bearer server-only-test-key");
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO trapa_auth_challenges")));
  assert.ok(!calls.some(call => call.params.includes(emailRequest.body.text.match(/token=([A-Za-z0-9_-]{43})/)[1])));
});

test("seller email sign-in applies a privacy-preserving per-email rate limit", async () => {
  const rateKeys = [];
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: " Person@Example.COM " })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("rate limit must run before database access"); } },
    TRAPA_RATE_LIMITER: { limit: async ({ key }) => { rateKeys.push(key); return { success: key.startsWith("account-signin:") }; } },
    RESEND_API_KEY: "server-only-test-key",
    TRAPA_EMAIL_FROM: "TRAPA <login@example.com>"
  });
  assert.equal(response.status, 429);
  assert.equal(rateKeys.length, 2);
  assert.match(rateKeys[0], /^account-signin:/);
  assert.match(rateKeys[1], /^account-signin-email:[A-Za-z0-9_-]{43}$/);
  assert.equal(rateKeys[1].includes("person@example.com"), false);
  assert.equal(databaseTouched, false);
});

test("invalid email sign-in requests receive the same generic response without creating an account", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email" })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("must not connect"); } },
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    RESEND_API_KEY: "server-only-test-key",
    TRAPA_EMAIL_FROM: "TRAPA <login@example.com>"
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).accepted, true);
  assert.equal(databaseTouched, false);
});

test("account email sign-in rejects malformed JSON and provider failures safely", async () => {
  const malformed = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{"
  }), {
    TRAPA_DB_POOL: { connect: async () => { throw new Error("must not connect"); } },
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    RESEND_API_KEY: "server-only-test-key",
    TRAPA_EMAIL_FROM: "TRAPA <login@example.com>"
  });
  assert.equal(malformed.status, 400);
  globalThis.fetch = async () => new Response("provider failure", { status: 500 });
  const failed = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "person@example.com" })
  }), {
    TRAPA_DB_POOL: {
      connect: async () => ({
        query: async sql => sql.includes("INSERT INTO trapa_users")
          ? { rows: [{ id: "42" }], rowCount: 1 }
          : { rows: [], rowCount: 1 },
        release() {}
      })
    },
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) },
    RESEND_API_KEY: "server-only-test-key",
    TRAPA_EMAIL_FROM: "TRAPA <login@example.com>"
  });
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /provider failure|server-only-test-key/);
});


test("seller sign-in confirmation rejects requests without a same-origin header", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("must not connect"); } },
    TRAPA_WEB_ORIGIN: "https://www.trapa.market"
  });
  assert.equal(response.status, 403);
  assert.equal(databaseTouched, false);
});

test("seller sign-in confirmation rejects JSON and other non-form content types", async () => {
  let databaseTouched = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/verify", {
    method: "POST",
    headers: {
      Origin: "https://trapa-api.example",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ token: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseTouched = true; throw new Error("must not connect"); } },
    TRAPA_WEB_ORIGIN: "https://www.trapa.market"
  });
  assert.equal(response.status, 415);
  assert.equal(databaseTouched, false);
});
