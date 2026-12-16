import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_founder_payment_ledger.sql", import.meta.url), "utf8");

test("founder ledger migration is explicit, transaction-wrapped, and non-destructive", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /intentionally NOT applied by application startup/i);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM|ALTER\s+TABLE\s+.*DROP/i);
});

test("provider event identity is unique to prevent duplicate webhook processing", () => {
  assert.match(sql, /provider_event_id TEXT NOT NULL/);
  assert.match(sql, /UNIQUE \(provider, provider_account_ref, provider_event_id\)/);
  assert.match(sql, /payload_sha256 BYTEA NOT NULL/);
  assert.match(sql, /octet_length\(payload_sha256\) = 32/);
  assert.match(sql, /verified_at TIMESTAMPTZ NOT NULL/);
});

test("transactions use integer minor units and unique provider transaction identifiers", () => {
  assert.match(sql, /gross_minor BIGINT NOT NULL CHECK \(gross_minor > 0\)/);
  assert.match(sql, /fee_minor BIGINT/);
  assert.match(sql, /net_minor BIGINT/);
  assert.match(sql, /UNIQUE \(provider, provider_account_ref, provider_transaction_id\)/);
  assert.doesNotMatch(sql, /amount\s+(REAL|FLOAT|DOUBLE|NUMERIC\s*\()/i);
});

test("refunds, disputes, reversals, fees, and payouts are separate adjustments", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_payment_adjustments/);
  for (const kind of ["refund", "dispute", "reversal", "fee", "payout"]) {
    assert.match(sql, new RegExp("'" + kind + "'"));
  }
  assert.match(sql, /source_event_id BIGINT NOT NULL REFERENCES trapa_payment_events\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /amount_minor BIGINT NOT NULL CHECK \(amount_minor > 0\)/);
});

test("provider-confirmed balances are stored separately from sales totals", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_provider_balance_snapshots/);
  assert.match(sql, /available_minor BIGINT NOT NULL CHECK \(available_minor >= 0\)/);
  assert.match(sql, /pending_minor BIGINT NOT NULL CHECK \(pending_minor >= 0\)/);
  assert.match(sql, /reserved_minor BIGINT NOT NULL CHECK \(reserved_minor >= 0\)/);
  assert.match(sql, /captured_at TIMESTAMPTZ NOT NULL/);
  assert.match(sql, /not a bank balance or a guarantee of instant withdrawal/i);
});

test("ledger records preserve their verified source events", () => {
  assert.match(sql, /source_event_id BIGINT NOT NULL REFERENCES trapa_payment_events\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /REFERENCES trapa_payment_transactions\(id\) ON DELETE RESTRICT/);
});


test("pending orders snapshot server-authoritative prices and bind one transaction", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_payment_orders/);
  assert.match(sql, /order_ref TEXT NOT NULL UNIQUE/);
  assert.match(sql, /product_code TEXT NOT NULL/);
  assert.match(sql, /amount_minor BIGINT NOT NULL CHECK \(amount_minor > 0\)/);
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'pending'/);
  assert.match(sql, /expires_at TIMESTAMPTZ NOT NULL/);
  assert.match(sql, /order_id BIGINT NOT NULL REFERENCES trapa_payment_orders\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /UNIQUE \(order_id\)/);
  assert.doesNotMatch(sql, /buyer_email|customer_email|card_number|cvv/i);
});
