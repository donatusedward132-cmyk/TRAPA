import test from "node:test";
import assert from "node:assert/strict";
import { findPayFastAttemptForVerification, recordVerifiedPayFastEvent } from "../worker/payfast-payment-repository.js";

function fixture({ orderStatus = "pending", providerPaymentId = null, expiresAt = "2099-01-01T00:00:00.000Z", amountCents = 2500, found = true, providerIdOwner = false, platformRevenueType = null } = {}) {
  const calls = [];
  const row = {
    attempt_id: "7", attempt_status: "pending", provider_payment_id: providerPaymentId,
    order_id: "9", order_reference: "order-ref-0001", product_code: "trapa-monthly", platform_revenue_type: platformRevenueType,
    amount_cents: String(amountCents), order_status: orderStatus,
    expires_at: expiresAt
  };
  const client = {
    async query(sql, params = []) {
      calls.push({ sql: String(sql), params });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rowCount: 0, rows: [] };
      if (String(sql).includes("SELECT a.id AS attempt_id")) return { rowCount: found ? 1 : 0, rows: found ? [row] : [] };
      if (String(sql).includes("SELECT id FROM trapa_payment_events")) return { rowCount: 0, rows: [] };
      if (String(sql).includes("SELECT id FROM trapa_payment_attempts WHERE provider")) return { rowCount: providerIdOwner ? 1 : 0, rows: providerIdOwner ? [{ id: "88" }] : [] };
      if (String(sql).includes("INSERT INTO trapa_payment_events")) return { rowCount: 1, rows: [{ id: "33" }] };
      if (String(sql).includes("INSERT INTO trapa_payment_unmatched_events")) return { rowCount: 1, rows: [{ id: "44" }] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: "RELEASE" }); }
  };
  return { pool: { async connect() { return client; } }, calls };
}

const valid = {
  verified: true, payfastConfirmed: true, currency: "ZAR", expectedMerchantId: "merchant-1",
  attemptReference: "attempt-ref-0001", providerPaymentId: "pf-123",
  providerStatus: "COMPLETE", fingerprintHex: "a".repeat(64),
  grossCents: 2500, feeCents: -50, netCents: 2450,
  merchantId: "merchant-1", sourceHost: "sandbox.payfast.co.za",
  verifiedAt: "2026-12-16T00:00:00.000Z"
};

test("refuses notifications that have not passed both verification gates", async () => {
  const { pool, calls } = fixture();
  await assert.rejects(recordVerifiedPayFastEvent(pool, { ...valid, payfastConfirmed: false }), /fully verified/);
  assert.equal(calls.length, 0);
});

test("records a confirmed payment atomically and only then marks the order paid", async () => {
  const { pool, calls } = fixture();
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "recorded");
  assert.equal(result.orderStatus, "paid");
  assert.ok(calls.some(call => call.sql.includes("FOR UPDATE OF a, o")));
  assert.ok(calls.some(call => call.sql.includes("SET status = 'paid'")));
  assert.equal(calls[0].sql, "BEGIN");
  assert.equal(calls.at(-2).sql, "COMMIT");
  assert.equal(calls.at(-1).sql, "RELEASE");
});

test("records only explicitly marked TRAPA-owned payments in the founder ledger", async () => {
  const { pool, calls } = fixture({ platformRevenueType: "subscription" });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "recorded");
  const ledgerCall = calls.find(call => call.sql.includes("INSERT INTO trapa_platform_revenue_ledger"));
  assert.ok(ledgerCall);
  assert.deepEqual(ledgerCall.params, [
    "pf-123", "order-ref-0001", "subscription", "trapa-monthly",
    2500, 50, 2450, valid.verifiedAt
  ]);
});

test("does not count seller storefront payments as founder revenue", async () => {
  const { pool, calls } = fixture({ platformRevenueType: null });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "recorded");
  assert.ok(!calls.some(call => call.sql.includes("INSERT INTO trapa_platform_revenue_ledger")));
});

test("quarantines unknown attempts without dropping the confirmed notification", async () => {
  const { pool, calls } = fixture({ found: false });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "quarantined");
  assert.equal(result.reason, "unknown_attempt");
  assert.ok(calls.some(call => call.sql.includes("trapa_payment_unmatched_events")));
  assert.ok(!calls.some(call => call.sql.includes("SET status = 'paid'")));
});

test("quarantines amount mismatches and never credits them", async () => {
  const { pool, calls } = fixture({ amountCents: 2501 });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "quarantined");
  assert.equal(result.reason, "invalid_order_amount");
  assert.ok(!calls.some(call => call.sql.includes("SET status = 'paid'")));
});

test("holds a successful payment arriving after expiry for manual review", async () => {
  const { pool, calls } = fixture({ expiresAt: "2000-01-01T00:00:00.000Z" });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "manual_review");
  assert.equal(result.orderStatus, "manual_review");
  assert.ok(calls.some(call => call.sql.includes("SET status = 'manual_review'")));
});

test("rolls back the transaction when persistence fails", async () => {
  const { pool } = fixture();
  pool.connect = async () => ({
    async query(sql) {
      if (sql === "BEGIN") return { rowCount: 0, rows: [] };
      if (String(sql).includes("SELECT a.id AS attempt_id")) throw new Error("database unavailable");
      if (sql === "ROLLBACK" || sql === "COMMIT") return { rowCount: 0, rows: [] };
      return { rowCount: 0, rows: [] };
    },
    release() {}
  });
  await assert.rejects(recordVerifiedPayFastEvent(pool, valid), /database unavailable/);
});

test("rejects a notification from a different merchant before opening a transaction", async () => {
  const { pool, calls } = fixture();
  await assert.rejects(
    recordVerifiedPayFastEvent(pool, { ...valid, merchantId: "attacker-merchant" }),
    /merchant does not match/
  );
  assert.equal(calls.length, 0);
});

test("holds conflicting provider payment IDs for manual review", async () => {
  const { pool, calls } = fixture({ providerPaymentId: "different-provider-id" });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "manual_review");
  assert.equal(result.orderStatus, "manual_review");
  assert.ok(calls.some(call => call.sql.includes("SET status = 'manual_review'")));
});

test("does not erase a previously credited payment when a conflicting provider ID arrives", async () => {
  const { pool, calls } = fixture({ orderStatus: "paid", providerPaymentId: "original-provider-id" });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "manual_review");
  assert.equal(result.orderStatus, "paid");
  assert.ok(!calls.some(call => call.sql.includes("SET status = 'manual_review'")));
});

test("does not downgrade a paid order when a cancellation notification arrives late", async () => {
  const { pool, calls } = fixture({ orderStatus: "paid", providerPaymentId: "pf-123" });
  const result = await recordVerifiedPayFastEvent(pool, { ...valid, providerStatus: "CANCELLED", fingerprintHex: "b".repeat(64) });
  assert.equal(result.outcome, "manual_review");
  assert.equal(result.orderStatus, "paid");
  assert.ok(!calls.some(call => call.sql.includes("SET status = 'cancelled'")));
});

test("holds a PayFast provider ID already assigned to another TRAPA attempt", async () => {
  const { pool, calls } = fixture({ providerIdOwner: true });
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "manual_review");
  assert.equal(result.orderStatus, "manual_review");
  assert.ok(calls.some(call => call.sql.includes("provider_payment_id = $1 AND id <> $2")));
  assert.ok(calls.some(call => call.sql.includes("SET status = 'manual_review'")));
  assert.ok(!calls.some(call => call.sql.includes("SET provider_payment_id = $2")));
});

test("takes a transaction-scoped advisory lock before checking a provider ID owner", async () => {
  const { pool, calls } = fixture();
  const result = await recordVerifiedPayFastEvent(pool, valid);
  assert.equal(result.outcome, "recorded");
  const lockIndex = calls.findIndex(call => call.sql.includes("pg_advisory_xact_lock(hashtext($1))"));
  const ownerIndex = calls.findIndex(call => call.sql.includes("provider_payment_id = $1 AND id <> $2"));
  assert.ok(lockIndex > 0);
  assert.ok(ownerIndex > lockIndex);
  assert.deepEqual(calls[lockIndex].params, ["pf-123"]);
});

test("preflight lookup returns the expected amount without changing payment state", async () => {
  let captured;
  const pool = {
    async query(sql, params) {
      captured = { sql: String(sql), params };
      return { rows: [{
        attempt_reference: "attempt-ref-0001",
        attempt_status: "pending",
        amount_cents: "2500",
        order_status: "pending"
      }] };
    }
  };
  const result = await findPayFastAttemptForVerification(pool, "attempt-ref-0001");
  assert.deepEqual(result, {
    attemptReference: "attempt-ref-0001",
    amountCents: 2500,
    attemptStatus: "pending",
    orderStatus: "pending"
  });
  assert.deepEqual(captured.params, ["attempt-ref-0001"]);
  assert.match(captured.sql, /JOIN trapa_payment_orders/);
  assert.doesNotMatch(captured.sql, /UPDATE|INSERT|DELETE/i);
});

test("preflight lookup fails closed for unknown attempts and unsafe amounts", async () => {
  assert.equal(await findPayFastAttemptForVerification({ query: async () => ({ rows: [] }) }, "attempt-ref-0001"), null);
  await assert.rejects(
    findPayFastAttemptForVerification({ query: async () => ({ rows: [{ attempt_reference: "attempt-ref-0001", amount_cents: "9007199254740992" }] }) }, "attempt-ref-0001"),
    /Stored payment amount is invalid/
  );
});
