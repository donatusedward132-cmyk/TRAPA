import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { confirmPayFastItn } from "./payfast-itn-server-confirmation.js";

// These tests exercise the isolated provider confirmation helper; no live call is made.

const unsignedBody = "merchant_id=10000100&pf_payment_id=123456&item_name=TRAPA+test&empty=&m_payment_id=ORDER-1";
const signature = createHash("md5").update(unsignedBody, "utf8").digest("hex");
const rawBody = unsignedBody + "&signature=" + signature;

function response(body, { status = 200 } = {}) {
  return new Response(body, { status });
}

test("posts ordered ITN parameters without the signature to the sandbox validation endpoint", async () => {
  let captured;
  const result = await confirmPayFastItn({
    rawBody,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return response("VALID");
    }
  });
  assert.deepEqual(result, { valid: true, reason: "confirmed" });
  assert.equal(captured.url, "https://sandbox.payfast.co.za/eng/query/validate");
  assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.body, unsignedBody);
  assert.equal(captured.options.body.includes("signature="), false);
  assert.equal(captured.options.body.includes("empty="), true);
  assert.equal(captured.options.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(captured.options.redirect, "error");
  assert.ok(captured.options.signal);
});

test("uses the live endpoint only when live mode is explicitly selected", async () => {
  let url;
  const result = await confirmPayFastItn({
    rawBody,
    mode: "live",
    fetchImpl: async target => { url = target; return response("VALID"); }
  });
  assert.equal(result.valid, true);
  assert.equal(url, "https://www.payfast.co.za/eng/query/validate");
});

test("rejects non-VALID, non-success and oversized provider responses", async () => {
  assert.equal((await confirmPayFastItn({ rawBody, fetchImpl: async () => response("INVALID") })).valid, false);
  assert.equal((await confirmPayFastItn({ rawBody, fetchImpl: async () => response("VALID", { status: 503 }) })).reason, "http_error");
  assert.equal((await confirmPayFastItn({ rawBody, fetchImpl: async () => response("V".repeat(65)) })).reason, "unexpected_response");
});

test("fails closed on malformed inputs and unsupported modes", async () => {
  assert.equal((await confirmPayFastItn({ rawBody: "" })).reason, "invalid_body");
  assert.equal((await confirmPayFastItn({ rawBody, mode: "other", fetchImpl: async () => response("VALID") })).reason, "invalid_mode");
  assert.equal((await confirmPayFastItn({ rawBody, timeoutMs: 20, fetchImpl: async () => response("VALID") })).reason, "invalid_timeout");
});

test("fails closed on network errors and timeouts", async () => {
  assert.equal((await confirmPayFastItn({ rawBody, fetchImpl: async () => { throw new Error("offline"); } })).reason, "network_error");
  const result = await confirmPayFastItn({
    rawBody,
    fetchImpl: async (_url, options) => {
      const error = new Error("aborted");
      error.name = "AbortError";
      assert.ok(options.signal);
      throw error;
    }
  });
  assert.equal(result.valid, false);
  assert.equal(result.reason, "timeout");
});
