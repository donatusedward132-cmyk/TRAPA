import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_payfast_payment_ledger.sql", import.meta.url), "utf8");

test("payment ledger migration is explicit, transactional and non-destructive", () => {
  assert.ok(sql.startsWith("--"));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("orders use integer cents, ZAR and a constrained lifecycle", () => {
  assert.match(sql, /amount_cents BIGINT NOT NULL CHECK \(amount_cents > 0\)/);
  assert.match(sql, /currency CHAR\(3\) NOT NULL DEFAULT 'ZAR' CHECK \(currency = 'ZAR'\)/);
  assert.ok(sql.includes("'pending', 'paid', 'cancelled', 'failed', 'expired', 'refunded', 'reversed'"));
  assert.match(sql, /order_reference TEXT NOT NULL UNIQUE/);
  assert.ok(sql.includes("expires_at > created_at"));
  assert.ok(sql.includes("status IN ('paid', 'refunded', 'reversed')) = (paid_at IS NOT NULL)"));
});

test("payment attempts are linked to one order and deduplicate provider payment IDs", () => {
  assert.match(sql, /order_id BIGINT NOT NULL REFERENCES trapa_payment_orders\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /provider_payment_id TEXT UNIQUE/);
  assert.ok(sql.includes("provider = 'payfast'"));
});

test("only verified, fingerprinted events with reconciled amounts are represented", () => {
  assert.match(sql, /event_fingerprint BYTEA NOT NULL UNIQUE/);
  assert.match(sql, /octet_length\(event_fingerprint\) = 32/);
  assert.match(sql, /verified_at TIMESTAMPTZ NOT NULL/);
  assert.match(sql, /gross_cents BIGINT NOT NULL CHECK \(gross_cents >= 0\)/);
  assert.ok(sql.includes("gross_cents + fee_cents = net_cents"));
  assert.ok(sql.includes("source_host IN"));
  assert.doesNotMatch(sql, /card_number|cvv|raw_payload|access_token/i);
});

test("ledger records use restrictive foreign keys to preserve audit history", () => {
  assert.match(sql, /REFERENCES trapa_payment_orders\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /REFERENCES trapa_payment_attempts\(id\) ON DELETE RESTRICT/);
});
