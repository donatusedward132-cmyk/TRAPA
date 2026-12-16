import test from "node:test";
import assert from "node:assert/strict";
import { comparePayFastItnToPendingOrder, payFastZarToMinorUnits } from "../worker/payfast-itn-validation.mjs";

const order = {
  order_ref: "trapa_order_123456789",
  provider: "payfast",
  provider_account_ref: "10000100",
  currency: "ZAR",
  amount_minor: 1299,
  status: "pending",
  expires_at: "2030-01-01T00:00:00.000Z"
};
const fields = {
  merchant_id: "10000100",
  payment_status: "COMPLETE",
  m_payment_id: order.order_ref,
  pf_payment_id: "123456789",
  amount_gross: "12.99"
};

test("converts ZAR decimals to cents exactly", () => {
  assert.equal(payFastZarToMinorUnits("12.9"), 1290);
  assert.equal(payFastZarToMinorUnits("12.99"), 1299);
  assert.throws(() => payFastZarToMinorUnits("12.999"), /decimal/);
  assert.throws(() => payFastZarToMinorUnits("-1.00"), /decimal/);
  assert.throws(() => payFastZarToMinorUnits("1e2"), /decimal/);
});

test("matches a complete ITN to its trusted, unexpired pending order", () => {
  const result = comparePayFastItnToPendingOrder({
    fields, order, merchantId: "10000100", now: new Date("2029-01-01T00:00:00.000Z")
  });
  assert.equal(result.valid, true);
  assert.equal(result.requiresServerValidation, true);
  assert.deepEqual(result.transaction, {
    providerTransactionId: "123456789",
    orderRef: order.order_ref,
    grossMinor: 1299,
    currency: "ZAR",
    status: "paid"
  });
  assert.equal("email_address" in result.transaction, false);
  const postgresRow = comparePayFastItnToPendingOrder({
    fields, order: { ...order, amount_minor: "1299" }, merchantId: "10000100",
    now: new Date("2029-01-01T00:00:00.000Z")
  });
  assert.equal(postgresRow.valid, true);
});

test("rejects wrong merchant, amount, order, status, expiry, and transaction id", () => {
  const check = (patch, merchantId = "10000100") => comparePayFastItnToPendingOrder({
    fields: { ...fields, ...patch }, order, merchantId, now: new Date("2029-01-01T00:00:00.000Z")
  });
  assert.equal(check({}, "99999999").reason, "merchant_mismatch");
  assert.equal(comparePayFastItnToPendingOrder({
    fields, order: { ...order, provider_account_ref: "different-account" },
    merchantId: "10000100", now: new Date("2029-01-01T00:00:00.000Z")
  }).reason, "order_provider_account_mismatch");
  assert.equal(check({ amount_gross: "13.00" }).reason, "amount_mismatch");
  assert.equal(check({ m_payment_id: "another-order" }).reason, "order_reference_mismatch");
  assert.equal(check({ payment_status: "PENDING" }).reason, "payment_not_complete");
  assert.equal(check({ pf_payment_id: "bad-id" }).reason, "invalid_provider_transaction_id");
  assert.equal(comparePayFastItnToPendingOrder({
    fields, order: { ...order, expires_at: "2028-01-01T00:00:00.000Z" },
    merchantId: "10000100", now: new Date("2029-01-01T00:00:00.000Z")
  }).reason, "order_expired");
  assert.equal(comparePayFastItnToPendingOrder({
    fields, order: { ...order, status: "paid" }, merchantId: "10000100",
    now: new Date("2029-01-01T00:00:00.000Z")
  }).reason, "order_not_pending");
});

test("requires configured merchant and rejects malformed amounts", () => {
  assert.equal(comparePayFastItnToPendingOrder({ fields, order, merchantId: "" }).reason, "merchant_not_configured");
  assert.equal(comparePayFastItnToPendingOrder({
    fields: { ...fields, amount_gross: "12.999" }, order, merchantId: "10000100"
  }).reason, "invalid_gross_amount");
});
