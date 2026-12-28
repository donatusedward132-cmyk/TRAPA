import test from "node:test";
import assert from "node:assert/strict";
import {
  checkPayFastItnOrder,
  isPayFastSourceIp,
  parsePayFastAmountCents,
  parsePayFastItnBody,
  verifyPayFastItnSignature
} from "./payfast-itn-validation.js";
import { createHash } from "node:crypto";

function encode(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*~]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).replace(/%20/g, '+');
}
function makeItn(fields, passphrase = "test-pass") {
  const body = fields.map(([k,v]) => k + "=" + encode(v)).join("&");
  const signature = createHash("md5").update(body + "&passphrase=" + encode(passphrase)).digest("hex");
  return body + "&signature=" + signature;
}
const fields = [
  ["m_payment_id", "TRAPA-ORDER-0001"],
  ["pf_payment_id", "987654321"],
  ["payment_status", "COMPLETE"],
  ["amount_gross", "100.00"],
  ["amount_fee", "-4.60"],
  ["amount_net", "95.40"],
  ["merchant_id", "10000100"],
  ["optional_blank", ""]
];

test("parses ordered ITN fields and rejects duplicates, malformed signatures and oversized bodies", () => {
  const parsed = parsePayFastItnBody(makeItn(fields));
  assert.equal(parsed.entries[0][0], "m_payment_id");
  assert.equal(parsed.signature.length, 32);
  assert.throws(() => parsePayFastItnBody(makeItn(fields) + "&merchant_id=other"), /duplicate/);
  assert.throws(() => parsePayFastItnBody("merchant_id=1&signature=bad"), /signature/);
  const valid = makeItn(fields);
  assert.throws(() => parsePayFastItnBody(valid + "&extra=value"), /signature/);
  assert.throws(() => parsePayFastItnBody("x".repeat(12001)), /too large/);
});

test("verifies the ITN signature over original ordered fields and passphrase", () => {
  const parsed = parsePayFastItnBody(makeItn(fields));
  assert.equal(verifyPayFastItnSignature(parsed.entries, parsed.signature, "test-pass"), true);
  assert.equal(verifyPayFastItnSignature(parsed.entries, parsed.signature, "wrong-pass"), false);
  assert.equal(verifyPayFastItnSignature(parsed.entries, parsed.signature, "test-pass") &&
    verifyPayFastItnSignature([...parsed.entries].reverse(), parsed.signature, "test-pass"), false);
});

test("checks merchant, order reference, gross amount and fee/net reconciliation", () => {
  const parsed = parsePayFastItnBody(makeItn(fields));
  const result = checkPayFastItnOrder({
    ...parsed,
    passphrase: "test-pass",
    expectedMerchantId: "10000100",
    expectedOrderReference: "TRAPA-ORDER-0001",
    expectedAmountCents: 10000
  });
  assert.equal(result.signatureValid, true);
  assert.equal(result.merchantMatches, true);
  assert.equal(result.orderMatches, true);
  assert.equal(result.amountMatches, true);
  assert.equal(result.amountsReconcile, true);
  assert.equal(result.canMarkPaid, false);
  assert.equal(result.requiresPayFastServerConfirmation, true);
});

test("rejects mismatched order or amounts and never promotes a local check to paid", () => {
  const parsed = parsePayFastItnBody(makeItn(fields));
  const result = checkPayFastItnOrder({
    ...parsed, passphrase: "test-pass", expectedMerchantId: "10000100",
    expectedOrderReference: "OTHER-ORDER", expectedAmountCents: 9900
  });
  assert.equal(result.orderMatches, false);
  assert.equal(result.amountMatches, false);
  assert.equal(result.canMarkPaid, false);
});

test("accepts only PayFast-published IPv4 ranges and rejects invalid addresses", () => {
  assert.equal(isPayFastSourceIp("197.97.145.145"), true);
  assert.equal(isPayFastSourceIp("41.74.179.200"), true);
  assert.equal(isPayFastSourceIp("8.8.8.8"), false);
  assert.equal(isPayFastSourceIp("999.1.1.1"), false);
  assert.equal(isPayFastSourceIp("::1"), false);
});

test("parses decimal amounts into integer cents without floating point", () => {
  assert.equal(parsePayFastAmountCents("100.00"), 10000);
  assert.equal(parsePayFastAmountCents("-4.60", {allowNegative:true}), -460);
  assert.throws(() => parsePayFastAmountCents("1.234"), /decimal/);
});
