import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/005_payfast_event_reconciliation.sql", import.meta.url), "utf8");

test("event reconciliation migration is transactional and does not rewrite existing payment rows", () => {
  assert.ok(sql.startsWith("--"));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.ok(!/DROP TABLE|TRUNCATE TABLE|DELETE FROM|UPDATE trapa_payment_events/i.test(sql));
});

test("unmatched verified events have unique fingerprints and bounded audit metadata", () => {
  assert.match(sql, /event_fingerprint BYTEA NOT NULL UNIQUE/);
  assert.match(sql, /provider_payment_id TEXT NOT NULL/);
  assert.match(sql, /provider_status TEXT NOT NULL CHECK/);
  assert.match(sql, /reason TEXT NOT NULL CHECK/);
  assert.match(sql, /octet_length\(event_fingerprint\) = 32/);
  assert.match(sql, /char_length\(provider_payment_id\) BETWEEN 1 AND 64/);
  assert.doesNotMatch(sql, /raw_body|card_number|cvv|passphrase|merchant_key/i);
});

test("event review reasons are required exactly when reconciliation is manual review", () => {
  assert.match(sql, /reconciliation_status TEXT NOT NULL DEFAULT 'accepted'/);
  assert.match(sql, /'accepted', 'manual_review'/);
  assert.match(sql, /reconciliation_status = 'manual_review'[\s\S]*reconciliation_reason IS NOT NULL/);
});
