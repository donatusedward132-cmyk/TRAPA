import test from "node:test";
import assert from "node:assert/strict";
import { validatePayFastItnWithServer } from "../worker/payfast-server-validation.mjs";

const fields = {
  merchant_id: "10000100",
  m_payment_id: "order-123",
  item_name: "Test Product",
  signature: "0123456789abcdef0123456789abcdef"
};

function response(status, bodyText) {
  return {
    status,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(bodyText));
        controller.close();
      }
    })
  };
}

test("posts ordered ITN fields to the fixed sandbox endpoint without the signature", async () => {
  let request;
  const valid = await validatePayFastItnWithServer({
    fields,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(200, "VALID");
    }
  });
  assert.equal(valid, true);
  assert.equal(request.url, "https://sandbox.payfast.co.za/eng/query/validate");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.redirect, "error");
  assert.equal(request.options.cache, "no-store");
  assert.equal(request.options.body, "merchant_id=10000100&m_payment_id=order-123&item_name=Test+Product");
  assert.equal(request.options.headers["content-type"], "application/x-www-form-urlencoded");
});

test("rejects non-VALID, non-200, and oversized responses", async () => {
  assert.equal(await validatePayFastItnWithServer({
    fields, fetchImpl: async () => response(200, "INVALID")
  }), false);
  assert.equal(await validatePayFastItnWithServer({
    fields, fetchImpl: async () => response(503, "VALID")
  }), false);
  assert.equal(await validatePayFastItnWithServer({
    fields, fetchImpl: async () => response(200, "VALID".padEnd(40, " "))
  }), false);
});

test("fails closed on missing response body and network errors", async () => {
  assert.equal(await validatePayFastItnWithServer({
    fields, fetchImpl: async () => ({ status: 200, body: null })
  }), false);
  await assert.rejects(
    validatePayFastItnWithServer({ fields, fetchImpl: async () => { throw new Error("network down"); } }),
    /network down/
  );
});

test("rejects malformed fields and unsafe timeout values before network access", async () => {
  let called = false;
  const fetchImpl = async () => { called = true; throw new Error("must not fetch"); };
  await assert.rejects(validatePayFastItnWithServer({ fields: null, fetchImpl }), /fields/);
  await assert.rejects(validatePayFastItnWithServer({
    fields: { merchant_id: "x", signature: "x" }, fetchImpl, timeoutMs: 1
  }), /timeout/);
  await assert.rejects(validatePayFastItnWithServer({
    fields: { merchant_id: "x", signature: "x", after: "bad" }, fetchImpl
  }), /end with a signature/);
  assert.equal(called, false);
});
