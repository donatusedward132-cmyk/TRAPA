import test from "node:test";
import assert from "node:assert/strict";
import { parsePayFastItnForm } from "../worker/payfast-itn.mjs";

test("parses URL-encoded ITN fields in received order", () => {
  const fields = parsePayFastItnForm("merchant_id=10000100&item_name=Tea+%26+Cake&signature=0123456789abcdef0123456789abcdef");
  assert.deepEqual(Object.keys(fields), ["merchant_id", "item_name", "signature"]);
  assert.equal(fields.item_name, "Tea & Cake");
});

test("rejects duplicate fields and fields after signature", () => {
  assert.throws(() => parsePayFastItnForm("amount=1&amount=2&signature=0123456789abcdef0123456789abcdef"), /Duplicate/);
  assert.throws(() => parsePayFastItnForm("amount=1&signature=0123456789abcdef0123456789abcdef&extra=x"), /final field/);
});

test("rejects missing signature, malformed encoding, and unsupported content type", () => {
  assert.throws(() => parsePayFastItnForm("amount=1"), /signature is missing/);
  assert.throws(() => parsePayFastItnForm("item_name=%ZZ&signature=0123456789abcdef0123456789abcdef"), /Malformed/);
  assert.throws(() => parsePayFastItnForm("amount=1&signature=0123456789abcdef0123456789abcdef", "application/json"), /content type/);
});

test("rejects oversized and excessive-field notifications", () => {
  assert.throws(() => parsePayFastItnForm("x".repeat(12001)), /too large/);
  const many = Array.from({ length: 65 }, (_, i) => `f${i}=x`).concat("signature=0123456789abcdef0123456789abcdef").join("&");
  assert.throws(() => parsePayFastItnForm(many), /Too many/);
});
