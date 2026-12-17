import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const origin = "https://donatusedward132-cmyk.github.io";
const originalFetch = globalThis.fetch;
const baseEnv = {
  OPENAI_API_KEY: "server-only-test-key",
  OPENAI_MODEL: "test-model",
  TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
};
const strategy = {
  businessName: "Sample Studio",
  businessType: "Local design service",
  location: "Durban, South Africa",
  offer: "Affordable logo and social media design",
  audience: "Small local businesses",
  goal: "Get five new customers",
  budget: "R500 per month",
  constraints: "No paid advertising yet"
};
afterEach(() => { globalThis.fetch = originalFetch; });

function request(body, extraHeaders = {}) {
  return new Request("https://trapa-api.example/api/business/strategy", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", ...extraHeaders },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
}

test("business strategy validates required fields before calling an AI provider", async () => {
  const response = await worker.fetch(request({ businessType: "Shop", offer: "Perfume" }), baseEnv);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /growth goal are required/);
});

test("business strategy calls configured AI server-side and returns a preview disclaimer", async () => {
  let providerRequest;
  globalThis.fetch = async (url, options) => {
    providerRequest = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ output_text: "Start by defining a clear local customer offer." }), {
      status: 200, headers: { "Content-Type": "application/json" }
    });
  };
  const response = await worker.fetch(request(strategy), baseEnv);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.provider, "OpenAI");
  assert.equal(body.preview, true);
  assert.match(body.answer, /clear local customer offer/);
  assert.match(body.notice, /No advertising, customer contact or external business action/);
  assert.equal(providerRequest.url, "https://api.openai.com/v1/responses");
  assert.equal(providerRequest.options.headers.Authorization, "Bearer server-only-test-key");
  assert.equal(providerRequest.body.model, "test-model");
  assert.match(providerRequest.body.instructions, /Do not claim to have researched live markets/);
  assert.match(providerRequest.body.input, /Durban, South Africa/);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});

test("business strategy can prepare a product description without external account access", async () => {
  let instructions = "";
  globalThis.fetch = async (_url, options) => {
    instructions = JSON.parse(options.body).instructions;
    return new Response(JSON.stringify({ output_text: "Suggested title: Handmade leather wallet." }), {
      status: 200, headers: { "Content-Type": "application/json" }
    });
  };
  const response = await worker.fetch(request({ ...strategy, service: "product_description" }), baseEnv);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /Handmade leather wallet/);
  assert.match(instructions, /product or service listing/);
  assert.match(instructions, /Never invent specifications/);
});

test("business strategy rejects unsupported service modes", async () => {
  const response = await worker.fetch(request({ ...strategy, service: "publish_to_store" }), baseEnv);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /supported business service/);
});

test("business strategy blocks requests when rate limit is exceeded", async () => {
  const response = await worker.fetch(request(strategy), {
    ...baseEnv, TRAPA_RATE_LIMITER: { limit: async () => ({ success: false }) }
  });
  assert.equal(response.status, 429);
});

test("business strategy fails closed when rate limiting is unavailable", async () => {
  const response = await worker.fetch(request(strategy), { OPENAI_API_KEY: "test", OPENAI_MODEL: "test" });
  assert.equal(response.status, 503);
});

test("business strategy rejects non-JSON requests", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/business/strategy", {
    method: "POST", headers: { Origin: origin, "Content-Type": "text/plain" }, body: "not json"
  }), baseEnv);
  assert.equal(response.status, 415);
});

test("retired public problem-solving endpoint cannot process requests", async () => {
  for (const method of ["GET", "POST"]) {
    const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
      method, headers: { Origin: origin, "Content-Type": "application/json" }, body: method === "POST" ? "{}" : undefined
    }), baseEnv);
    assert.equal(response.status, 410);
  }
});

test("founder revenue endpoint never exposes data without an authenticated session", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/founder/money", {
    headers: { Origin: origin }
  }), {
    GITHUB_CLIENT_ID: "test", GITHUB_CLIENT_SECRET: "test",
    TRAPA_FOUNDER_GITHUB_LOGIN: "founder", TRAPA_SESSION_SECRET: "x".repeat(40)
  });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Founder sign-in required/);
});

test("health route reports configuration without exposing credentials", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), baseEnv);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "online");
  assert.equal(body.aiConfigured, true);
  assert.equal(JSON.stringify(body).includes("server-only-test-key"), false);
});
