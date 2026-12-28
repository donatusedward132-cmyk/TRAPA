import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { handlePayFastItn } from "./payfast-itn-handler.js";

const passphrase = "sandbox-passphrase";
function encode(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*~]/g, c =>
    "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")
  ).replace(/%20/g, "+");
}
function makeBody(overrides = {}) {
  const fields = Object.entries({
    m_payment_id: "TRAPA-ATTEMPT-0001",
    pf_payment_id: "987654321",
    payment_status: "COMPLETE",
    amount_gross: "100.00",
    amount_fee: "-4.60",
    amount_net: "95.40",
    merchant_id: "10000100",
    ...overrides
  });
  const unsigned = fields.map(([k,v]) => k + "=" + encode(v)).join("&");
  const signature = createHash("md5").update(unsigned + "&passphrase=" + encode(passphrase)).digest("hex");
  return unsigned + "&signature=" + signature;
}
function makeRequest(body, headers = {}) {
  return new Request("https://trapa.example/api/payfast/itn", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(new TextEncoder().encode(body).byteLength),
      "X-Real-IP": "197.97.145.145",
      ...headers
    },
    body
  });
}
const env = {
  PAYFAST_MODE: "sandbox",
  PAYFAST_MERCHANT_ID: "10000100",
  PAYFAST_MERCHANT_KEY: "sandbox-merchant-key",
  PAYFAST_PASSPHRASE: passphrase
};
const expected = {
  attemptReference: "TRAPA-ATTEMPT-0001",
  amountCents: 10000,
  attemptStatus: "pending",
  orderStatus: "pending"
};
function deps(overrides = {}) {
  const calls = { find: 0, confirm: 0, record: 0, event: null };
  return {
    calls,
    options: {
      pool: { query: async () => ({ rows: [] }) },
      env,
      sourceIpVerifier: () => true,
      findAttempt: async () => { calls.find++; return expected; },
      confirm: async () => { calls.confirm++; return { valid: true }; },
      recordEvent: async (_pool, event) => { calls.record++; calls.event = event; return { outcome: "recorded" }; },
      ...overrides
    }
  };
}

test("records only after local signature/order checks and PayFast remote confirmation", async () => {
  const { options, calls } = deps();
  const response = await handlePayFastItn(makeRequest(makeBody()), options);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "OK");
  assert.equal(calls.find, 1);
  assert.equal(calls.confirm, 1);
  assert.equal(calls.record, 1);
  assert.equal(calls.event.verified, true);
  assert.equal(calls.event.payfastConfirmed, true);
  assert.equal(calls.event.grossCents, 10000);
  assert.equal(calls.event.feeCents, -460);
  assert.equal(calls.event.netCents, 9540);
  assert.equal(calls.event.currency, "ZAR");
});

test("rejects untrusted source before reading or querying payment data", async () => {
  const { options, calls } = deps({ sourceIpVerifier: () => false });
  const response = await handlePayFastItn(makeRequest(makeBody()), options);
  assert.equal(response.status, 403);
  assert.equal(calls.find, 0);
  assert.equal(calls.confirm, 0);
  assert.equal(calls.record, 0);
});

test("rejects invalid signature and mismatched amount without remote confirmation", async () => {
  const { options, calls } = deps();
  const invalid = makeBody().replace(/signature=[a-f0-9]+$/, "signature=00000000000000000000000000000000");
  assert.equal((await handlePayFastItn(makeRequest(invalid), options)).status, 400);
  const mismatch = makeBody({ amount_gross: "101.00", amount_net: "96.40" });
  assert.equal((await handlePayFastItn(makeRequest(mismatch), options)).status, 400);
  assert.equal(calls.confirm, 0);
  assert.equal(calls.record, 0);
});

test("does not record when PayFast server confirmation fails", async () => {
  const { options, calls } = deps({ confirm: async () => ({ valid: false, reason: "rejected" }) });
  const response = await handlePayFastItn(makeRequest(makeBody()), options);
  assert.equal(response.status, 503);
  assert.equal(calls.record, 0);
});

test("fails closed when merchant settings or attempt lookup are unavailable", async () => {
  const { options } = deps({ env: { ...env, PAYFAST_MERCHANT_KEY: "" } });
  assert.equal((await handlePayFastItn(makeRequest(makeBody()), options)).status, 503);
  const missing = deps({ findAttempt: async () => null });
  assert.equal((await handlePayFastItn(makeRequest(makeBody()), missing.options)).status, 404);
  assert.equal(missing.calls.confirm, 0);
  assert.equal(missing.calls.record, 0);
});

test("rejects wrong content type and oversized declared body", async () => {
  const { options } = deps();
  assert.equal((await handlePayFastItn(makeRequest(makeBody(), { "Content-Type": "application/json" }), options)).status, 415);
  assert.equal((await handlePayFastItn(makeRequest(makeBody(), { "Content-Length": "12001" }), options)).status, 413);
});

test("enforces the body byte limit even when Content-Length is absent", async () => {
  const { options } = deps();
  const request = new Request("https://trapa.example/api/payfast/itn", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Real-IP": "197.97.145.145"
    },
    body: "x".repeat(12001)
  });
  assert.equal((await handlePayFastItn(request, options)).status, 413);
});


test("rejects wrong merchant and attempt reference before remote confirmation", async () => {
  const { options, calls } = deps();
  const wrongMerchant = makeBody({ merchant_id: "99999999" });
  assert.equal((await handlePayFastItn(makeRequest(wrongMerchant), options)).status, 400);
  const wrongReference = makeBody({ m_payment_id: "TRAPA-ATTEMPT-OTHER" });
  assert.equal((await handlePayFastItn(makeRequest(wrongReference), options)).status, 400);
  assert.equal(calls.confirm, 0);
  assert.equal(calls.record, 0);
});

test("rejects non-POST methods without touching payment dependencies", async () => {
  const { options, calls } = deps();
  const request = new Request("https://trapa.example/api/payfast/itn", { method: "GET" });
  const response = await handlePayFastItn(request, options);
  assert.equal(response.status, 405);
  assert.equal(calls.find, 0);
  assert.equal(calls.confirm, 0);
  assert.equal(calls.record, 0);
});
