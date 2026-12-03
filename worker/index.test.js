import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const origin = "https://donatusedward132-cmyk.github.io";
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("health route reports configuration without exposing secrets", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: origin }
  }), { OPENAI_API_KEY: "private-test-key", OPENAI_MODEL: "test-model" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "online");
  assert.equal(body.aiConfigured, true);
  assert.equal(JSON.stringify(body).includes("private-test-key"), false);
});

test("rejects browser requests from an unapproved origin", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/health", {
    headers: { Origin: "https://untrusted.example" }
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
});

test("AI route returns a safe configuration error when secrets are missing", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "Unsafe road crossing" })
  }), {});
  assert.equal(response.status, 503);
});

test("AI route rejects malformed JSON", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{not-json"
  }), { OPENAI_API_KEY: "test", OPENAI_MODEL: "test-model" });
  assert.equal(response.status, 400);
});

test("AI route validates required problem text", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "   " })
  }), { OPENAI_API_KEY: "test", OPENAI_MODEL: "test-model" });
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
      constraints: "Limited budget"
    })
  }), { OPENAI_API_KEY: "server-only-secret", OPENAI_MODEL: "test-model" });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.answer, /mapping the crossing risks/);
  assert.equal(body.researched, false);
  assert.equal(providerRequest.url, "https://api.openai.com/v1/responses");
  assert.equal(providerRequest.options.headers.Authorization, "Bearer server-only-secret");
  assert.equal(providerRequest.body.model, "test-model");
  assert.ok(providerRequest.body.instructions);
  assert.ok(providerRequest.body.input.includes("busy road"));
});

test("AI route rejects oversized requests", async () => {
  const response = await worker.fetch(new Request("https://trapa-api.example/api/solve", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ problem: "x".repeat(13000) })
  }), { OPENAI_API_KEY: "test", OPENAI_MODEL: "test-model" });
  assert.equal(response.status, 413);
});
