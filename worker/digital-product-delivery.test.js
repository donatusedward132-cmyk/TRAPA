import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleDigitalProductDeliveryRequest, digitalProductStorageInternals } from "./digital-product-delivery.js";

const origin = "https://donatusedward132-cmyk.github.io";
const reference = "trapa_product_0123456789abcdef0123456789abcdef";
const token = "A".repeat(43);
const limiter = { limit: async () => ({ success: true }) };
const storage = {
  TRAPA_PRODUCTS_S3_ENDPOINT: "https://objects.example.test",
  TRAPA_PRODUCTS_S3_BUCKET: "trapa-private",
  TRAPA_PRODUCTS_S3_REGION: "us-east-1",
  TRAPA_PRODUCTS_S3_ACCESS_KEY_ID: "test-access",
  TRAPA_PRODUCTS_S3_SECRET_ACCESS_KEY: "test-secret",
  TRAPA_STARTER_KIT_OBJECT_KEY: "business-starter-kit/v1.zip"
};
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function makeRequest(path, method = "GET", body) {
  return new Request("https://trapa-api.example" + path, {
    method,
    headers: { Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
}

test("ignores unrelated routes", async () => {
  assert.equal(await handleDigitalProductDeliveryRequest(new Request("https://api.example/health"), {}, origin), null);
});

test("delivery email requires a verified paid order and matching customer email", async () => {
  const client = { async query(sql) {
    if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("SELECT id,product_code,customer_email,status")) {
      return { rows: [{ id: "3", product_code: "business-starter-kit", customer_email: "buyer@example.com", status: "pending" }] };
    }
    return { rows: [] };
  }, release() {} };
  const pool = { async connect() { return client; }, async query() { return { rows: [] }; } };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/delivery", "POST", { email: "buyer@example.com", reference }),
    { TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter, TRAPA_PUBLIC_API_URL: "https://trapa-api.example", RESEND_API_KEY: "re_test", TRAPA_EMAIL_FROM: "TRAPA <sales@example.com>" },
    origin
  );
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /No verified paid purchase/);
});

test("sends one secure email for a verified paid order and stores only a token hash", async () => {
  const calls = [];
  const client = { async query(sql, params = []) {
    calls.push({ sql, params });
    if (sql.includes("SELECT id,product_code,customer_email,status")) {
      return { rows: [{ id: "3", product_code: "business-starter-kit", customer_email: "buyer@example.com", status: "paid" }] };
    }
    if (sql.includes("SELECT token_hash,email_status")) return { rows: [] };
    return { rows: [] };
  }, release() {} };
  const pool = {
    async connect() { return client; },
    async query(sql, params = []) { calls.push({ sql, params }); return { rows: [] }; }
  };
  let sent;
  globalThis.fetch = async (url, options) => {
    sent = { url, body: JSON.parse(options.body) };
    return new Response("{}", { status: 200 });
  };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/delivery", "POST", { email: "Buyer@Example.com", reference }),
    { TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter, TRAPA_PUBLIC_API_URL: "https://trapa-api.example", RESEND_API_KEY: "re_test", TRAPA_EMAIL_FROM: "TRAPA <sales@example.com>" },
    origin
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).sent, true);
  assert.equal(sent.url, "https://api.resend.com/emails");
  assert.deepEqual(sent.body.to, ["buyer@example.com"]);
  assert.match(sent.body.text, /download\?token=[A-Za-z0-9_-]{43}/);
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO trapa_digital_product_download_tokens") && /^[a-f0-9]{64}$/.test(call.params[0])));
  assert.ok(calls.some(call => call.sql.includes("email_status='sent'")));
  assert.doesNotMatch(JSON.stringify(calls), new RegExp(token));
});

test("does not send another email while an active link has already been sent", async () => {
  const client = { async query(sql) {
    if (sql.includes("SELECT id,product_code,customer_email,status")) {
      return { rows: [{ id: "3", product_code: "business-starter-kit", customer_email: "buyer@example.com", status: "paid" }] };
    }
    if (sql.includes("SELECT token_hash,email_status")) return { rows: [{ token_hash: "a".repeat(64), email_status: "sent" }] };
    return { rows: [] };
  }, release() {} };
  const pool = { async connect() { return client; }, async query() { return { rows: [] }; } };
  globalThis.fetch = async () => { throw new Error("Email should not be resent"); };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/delivery", "POST", { email: "buyer@example.com", reference }),
    { TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter, TRAPA_PUBLIC_API_URL: "https://trapa-api.example", RESEND_API_KEY: "re_test", TRAPA_EMAIL_FROM: "TRAPA <sales@example.com>" },
    origin
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).sent, true);
});

test("download fails closed before consuming a token when private storage is not configured", async () => {
  let queried = false;
  const pool = { async query() { queried = true; return { rows: [] }; } };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/download?token=" + token),
    { TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter },
    origin
  );
  assert.equal(response.status, 503);
  assert.equal(queried, false);
});

test("download consumes a paid one-time token and streams the private object", async () => {
  const calls = [];
  const pool = { async query(sql, params = []) {
    calls.push({ sql, params });
    return { rows: [{ id: "3", product_code: "business-starter-kit" }] };
  } };
  let storageRequest;
  globalThis.fetch = async (url, options) => {
    storageRequest = { url, options };
    return new Response(new Uint8Array([80, 75, 3, 4]), { status: 200 });
  };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/download?token=" + token),
    { ...storage, TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter },
    origin
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "application/zip");
  assert.match(response.headers.get("Content-Disposition"), /attachment/);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store, max-age=0");
  assert.equal((await response.arrayBuffer()).byteLength, 4);
  assert.equal(storageRequest.options.method, "GET");
  assert.match(storageRequest.options.headers.Authorization, /^AWS4-HMAC-SHA256 /);
  assert.match(calls[0].sql, /email_status='sent'/);
  assert.match(calls[0].sql, /o.status='paid'/);
  assert.equal(calls[0].params[0], digitalProductStorageInternals.sha256(token));
});

test("expired or previously consumed download token is rejected", async () => {
  const pool = { async query() { return { rows: [] }; } };
  globalThis.fetch = async () => { throw new Error("Storage must not be called"); };
  const response = await handleDigitalProductDeliveryRequest(
    makeRequest("/api/digital-products/business-starter-kit/download?token=" + token),
    { ...storage, TRAPA_DB_POOL: pool, TRAPA_RATE_LIMITER: limiter },
    origin
  );
  assert.equal(response.status, 404);
});

test("storage configuration rejects public or unsafe object paths", () => {
  assert.equal(digitalProductStorageInternals.storageConfig({ ...storage, TRAPA_PRODUCTS_S3_ENDPOINT: "http://objects.example.test" }), null);
  assert.equal(digitalProductStorageInternals.storageConfig({ ...storage, TRAPA_STARTER_KIT_OBJECT_KEY: "../public.zip" }), null);
});

test("S3 request signs a private path without exposing credentials in the URL", () => {
  const config = digitalProductStorageInternals.storageConfig(storage);
  const signed = digitalProductStorageInternals.signedObjectRequest(config, new Date("2026-12-19T08:00:00.000Z"));
  assert.equal(new URL(signed.url).pathname, "/trapa-private/business-starter-kit/v1.zip");
  assert.equal(new URL(signed.url).search, "");
  assert.match(signed.headers.Authorization, /Credential=test-access\//);
  assert.doesNotMatch(signed.url, /test-secret|test-access/);
});
