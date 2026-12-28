import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPayFastSignature,
  payFastUrlEncode,
  verifyPayFastSignature
} from "./payfast-signatures.js";

test("PayFast form encoding uses plus for spaces and uppercase escapes", () => {
  assert.equal(payFastUrlEncode(" A B~C "), "A+B%7EC");
  assert.equal(payFastUrlEncode("a/b:c"), "a%2Fb%3Ac");
});

test("custom payment signature preserves field order and matches a fixed vector", () => {
  const fields = [
    ["merchant_id", "10000100"],
    ["merchant_key", "46f0cd694581a"],
    ["return_url", ""],
    ["amount", "100.00"],
    ["item_name", "Test Product"]
  ];
  assert.equal(
    buildPayFastSignature(fields, "test-pass"),
    "d7253daaf976dc71d6d277058a48895a"
  );
});

test("signature changes when the documented field order changes", () => {
  const fields = [
    ["merchant_id", "10000100"],
    ["amount", "100.00"],
    ["item_name", "Test Product"]
  ];
  const reversed = [...fields].reverse();
  assert.notEqual(buildPayFastSignature(fields), buildPayFastSignature(reversed));
});

test("ITN verification excludes the signature field and compares safely", () => {
  const fields = [
    ["merchant_id", "10000100"],
    ["pf_payment_id", "12345"],
    ["payment_status", "COMPLETE"],
    ["amount_gross", "100.00"],
    ["signature", "ignored-by-builder"]
  ];
  const signature = buildPayFastSignature(fields, "test-pass");
  assert.equal(verifyPayFastSignature(fields, signature, "test-pass"), true);
  assert.equal(verifyPayFastSignature(fields, signature.toUpperCase(), "test-pass"), false);
  assert.equal(verifyPayFastSignature(fields, "not-a-signature", "test-pass"), false);
  assert.equal(verifyPayFastSignature(fields, signature, "wrong-pass"), false);
});

test("empty fields are omitted and duplicate or malformed fields are rejected", () => {
  assert.equal(
    buildPayFastSignature([["merchant_id", "10000100"], ["email_address", ""]]),
    buildPayFastSignature([["merchant_id", "10000100"]])
  );
  assert.throws(() => buildPayFastSignature([["merchant_id", "1"], ["merchant_id", "2"]]), /Duplicate/);
  assert.throws(() => buildPayFastSignature([["bad field", "x"]]), /Invalid/);
  assert.throws(() => buildPayFastSignature({ merchant_id: "1" }), /ordered entries/);
});
