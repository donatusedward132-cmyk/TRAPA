import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPayFastSignatureString,
  createPayFastSignature,
  verifyPayFastSignature
} from "../worker/payfast-signature.mjs";

test("uses caller field order, PHP form encoding, and a trailing passphrase", () => {
  const fields = {
    merchant_id: "10000100",
    amount_gross: "100.00",
    item_name: "Test Product",
    signature: "ignored"
  };
  assert.equal(
    buildPayFastSignatureString(fields, "abc123"),
    "merchant_id=10000100&amount_gross=100.00&item_name=Test+Product&passphrase=abc123"
  );
  assert.equal(createPayFastSignature(fields, "abc123"), "56ca15523ff3ef5fd3e560e4a12e718e");
});

test("encodes special characters using uppercase percent escapes and trims values", () => {
  assert.equal(
    buildPayFastSignatureString({ item_name: "  Tea & Cake! ~  " }),
    "item_name=Tea+%26+Cake%21+%7E"
  );
});

test("verifies a signature and rejects altered, malformed, or missing signatures", () => {
  const fields = { merchant_id: "10000100", amount_gross: "100.00" };
  const signature = createPayFastSignature(fields, "abc123");
  assert.equal(verifyPayFastSignature(fields, signature, "abc123"), true);
  assert.equal(verifyPayFastSignature({ ...fields, amount_gross: "101.00" }, signature, "abc123"), false);
  assert.equal(verifyPayFastSignature(fields, "not-a-signature", "abc123"), false);
  assert.equal(verifyPayFastSignature(fields, null, "abc123"), false);
});

test("rejects non-scalar fields rather than silently signing ambiguous values", () => {
  assert.throws(() => buildPayFastSignatureString({ item_name: ["one", "two"] }), /scalar/);
});

test("stops parsing ITN fields at the signature field", () => {
  assert.equal(
    buildPayFastSignatureString({ first: "one", signature: "ignored", after: "not-signed" }),
    "first=one"
  );
});
