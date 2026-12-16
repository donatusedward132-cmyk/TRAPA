import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/004_payfast_manual_review.sql", import.meta.url), "utf8");

test("manual-review migration is explicit, transactional and non-destructive", () => {
  assert.ok(sql.startsWith("--"));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.doesNotMatch(sql, /DROP\\s+TABLE|TRUNCATE\\s+TABLE|DELETE\\s+FROM/i);
});

test("verified late or conflicting payments can be held without claiming they are paid", () => {
  assert.match(sql, /'manual_review'/);
  assert.match(sql, /manual_review_reason TEXT/);
  assert.match(sql, /status = 'manual_review'[\\s\\S]*manual_review_reason IS NOT NULL/);
  assert.match(sql, /char_length\\(manual_review_reason\\) BETWEEN 1 AND 160/);
  assert.match(sql, /status = 'manual_review'/);
  assert.doesNotMatch(sql, /UPDATE\\s+trapa_payment_orders\\s+SET\\s+status\\s*=\\s*'paid'/i);
});
