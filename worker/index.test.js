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
  assert.match(await dashboard.text(), /Payments not connected/);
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


test("public storefront reads fail closed when database is not configured", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/public/stores/sample-shop", {
    headers: { Origin: origin }
  }), {});
  assert.equal(response.status, 503);
});

test("public storefront returns only a published catalogue", async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (calls.length === 1) return { rows: [{ id: "7", slug: "sample-shop", display_name: "Sample Shop", description: "A sample", contact_method: "enquiry" }] };
      return { rows: [{ id: "11", name: "Mug", description: "Stoneware mug", price_minor: 9500, currency: "ZAR" }] };
    },
    async connect() { throw new Error("not used"); }
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/public/stores/sample-shop", {
    headers: { Origin: origin }
  }), { TRAPA_DB_POOL: pool });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.slug, "sample-shop");
  assert.equal(body.products[0].price_minor, 9500);
  assert.equal("image_key" in body.products[0], false);
  assert.match(calls[0].sql, /status = 'published'/);
  assert.match(calls[1].sql, /status = 'active'/);
});

test("public storefront does not reveal unpublished or unknown stores", async () => {
  const pool = {
    async query() { return { rows: [] }; },
    async connect() { throw new Error("not used"); }
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/public/stores/hidden-shop", {
    headers: { Origin: origin }
  }), { TRAPA_DB_POOL: pool });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Store not found." });
});


test("business store management rejects requests without an account session before database access", async () => {
  let queries = 0;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores", {
    method: "GET"
  }), { TRAPA_DB_POOL: { query: async () => { queries++; throw new Error("must not query"); } } });
  assert.equal(response.status, 401);
  assert.equal(queries, 0);
});

test("business store management requires a trusted origin for state-changing requests", async () => {
  let queries = 0;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: "__Host-trapa_session=" + "A".repeat(43) },
    body: JSON.stringify({ displayName: "Sample Shop" })
  }), { TRAPA_DB_POOL: { query: async () => { queries++; throw new Error("must not query"); } } });
  assert.equal(response.status, 403);
  assert.equal(queries, 0);
});

test("authenticated business owner can create a store through the session-protected API", async () => {
  const { createOpaqueToken, hashOpaqueToken, formatSessionCookie } = await import("./account-security.js");
  const token = createOpaqueToken();
  const digest = await hashOpaqueToken(token);
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes("FROM trapa_sessions")) {
        return { rows: [{ id: "42", email: "owner@example.com", expires_at: new Date(Date.now() + 60000).toISOString() }] };
      }
      if (sql.includes("INSERT INTO trapa_stores")) {
        return { rows: [{ id: "5", slug: "sample-shop", display_name: "Sample Shop", status: "draft" }] };
      }
      throw new Error("Unexpected SQL: " + sql);
    },
    async connect() { throw new Error("not used"); }
  };
  // The account repository query selects the joined user/session row. The
  // digest assertion confirms the cookie is hashed before reaching PostgreSQL.
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores", {
    method: "POST",
    headers: {
      Origin: "https://donatusedward132-cmyk.github.io",
      "Content-Type": "application/json",
      Cookie: formatSessionCookie(token)
    },
    body: JSON.stringify({ displayName: "Sample Shop", slug: "Sample Shop" })
  }), { TRAPA_DB_POOL: pool });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).store.slug, "sample-shop");
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /token_hash = \$1/);
  assert.equal(calls[0].params[0], "\\x" + digest);
  assert.deepEqual(calls[1].params, ["42", "sample-shop", "Sample Shop", "", "enquiry"]);
});


test("business API CORS preflight permits credentialed PATCH requests from the TRAPA site", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores/5", {
    method: "OPTIONS",
    headers: {
      Origin: "https://donatusedward132-cmyk.github.io",
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "content-type"
    }
  }), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://donatusedward132-cmyk.github.io");
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.match(response.headers.get("Access-Control-Allow-Methods") || "", /PATCH/);
});


test("customer sign-in fails closed until email delivery, database, and rate limiting are configured", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@example.com" })
  }), {});
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /not configured/);
});

test("customer sign-in requires a trusted origin before creating an account challenge", async () => {
  let databaseCalled = false;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@example.com" })
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseCalled = true; throw new Error("must not connect"); }, query: async () => { databaseCalled = true; } },
    TRAPA_EMAIL_DELIVERY: { fetch: async () => new Response(null, { status: 200 }) },
    TRAPA_PUBLIC_API_ORIGIN: "https://trapa-api.example",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });
  assert.equal(response.status, 403);
  assert.equal(databaseCalled, false);
});

test("customer sign-in sends a one-time link privately and never returns its token", async () => {
  const dbCalls = [];
  const pool = {
    async connect() {
      return {
        async query(sql, params = []) {
          dbCalls.push({ sql, params });
          if (sql.includes("INSERT INTO trapa_users")) return { rows: [{ id: 42 }], rowCount: 1 };
          return { rows: [], rowCount: 1 };
        },
        release() {}
      };
    },
    async query() { throw new Error("unexpected pool query"); }
  };
  let sent;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.10" },
    body: JSON.stringify({ email: "Owner@Example.com" })
  }), {
    TRAPA_DB_POOL: pool,
    TRAPA_EMAIL_DELIVERY: { fetch: async request => { sent = JSON.parse(await request.text()); return new Response(null, { status: 202 }); } },
    TRAPA_PUBLIC_API_ORIGIN: "https://trapa-api.example",
    TRAPA_RATE_LIMITER: { limit: async ({ key }) => { assert.ok(/account-signin-ip:192.0.2.10|account-signin-email:owner@example.com/.test(key)); return { success: true }; } }
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).accepted, true);
  assert.equal(sent.to, "owner@example.com");
  assert.match(sent.text, /api\/account\/verify\?token=[A-Za-z0-9_-]{43}/);
  assert.equal(JSON.stringify(sent).includes("Owner@Example.com"), false);
  assert.ok(dbCalls.some(call => call.sql.includes("INSERT INTO trapa_auth_challenges")));
  assert.equal(dbCalls.some(call => call.params.some(value => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value))), false);
});


test("customer sign-in enforces its streamed request limit without Content-Length", async () => {
  let databaseCalled = false;
  const oversized = JSON.stringify({ email: "owner@example.com", extra: "x".repeat(3000) });
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(oversized));
      controller.close();
    }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/account/sign-in", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: stream,
    duplex: "half"
  }), {
    TRAPA_DB_POOL: { connect: async () => { databaseCalled = true; throw new Error("must not connect"); }, query: async () => { databaseCalled = true; } },
    TRAPA_EMAIL_DELIVERY: { fetch: async () => new Response(null, { status: 200 }) },
    TRAPA_PUBLIC_API_ORIGIN: "https://trapa-api.example",
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });
  assert.equal(response.status, 413);
  assert.equal(databaseCalled, false);
});

test("business owner routes reject oversized streamed JSON before store writes", async () => {
  const { createOpaqueToken, formatSessionCookie } = await import("./account-security.js");
  const token = createOpaqueToken();
  let storeWrite = false;
  const pool = {
    async query(sql) {
      if (sql.includes("FROM trapa_sessions")) return { rows: [{ id: "42", email: "owner@example.com", expires_at: new Date(Date.now() + 60000).toISOString() }] };
      if (sql.includes("INSERT INTO trapa_stores")) storeWrite = true;
      throw new Error("Unexpected SQL: " + sql);
    },
    async connect() { throw new Error("not used"); }
  };
  const body = JSON.stringify({ displayName: "Sample Shop", extra: "x".repeat(14000) });
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(body)); controller.close(); }
  });
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", Cookie: formatSessionCookie(token) },
    body: stream,
    duplex: "half"
  }), { TRAPA_DB_POOL: pool });
  assert.equal(response.status, 413);
  assert.equal(storeWrite, false);
});


test("merchant enquiry inbox requires a verified session and scopes the query to the owner", async () => {
  const { createOpaqueToken, formatSessionCookie } = await import("./account-security.js");
  const token = createOpaqueToken();
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes("FROM trapa_sessions")) return { rows: [{ id: "42", email: "owner@example.com", expires_at: new Date(Date.now() + 60000).toISOString() }] };
      if (sql.includes("FROM trapa_store_enquiries")) return { rows: [{ id: "11", public_reference: "opaque-reference", customer_contact: "customer@example.com", items: [] }] };
      throw new Error("Unexpected SQL: " + sql);
    },
    async connect() { throw new Error("not used"); }
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores/5/enquiries", {
    headers: { Origin: origin, Cookie: formatSessionCookie(token) }
  }), { TRAPA_DB_POOL: pool });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.enquiries[0].id, "11");
  assert.match(calls[1].sql, /s\.owner_user_id = \$2/);
  assert.deepEqual(calls[1].params, ["5", "42"]);
});

test("merchant enquiry inbox rejects unauthenticated requests before querying enquiries", async () => {
  let queryCount = 0;
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/stores/5/enquiries", {
    headers: { Origin: origin }
  }), { TRAPA_DB_POOL: { query: async () => { queryCount++; throw new Error("must not query"); } } });
  assert.equal(response.status, 401);
  assert.equal(queryCount, 0);
});
