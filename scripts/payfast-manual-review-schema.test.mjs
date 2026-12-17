import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/004_payfast_manual_review.sql", import.meta.url), "utf8");

test("manual-review migration is explicit, transactional and non-destructive", () => {
  assert.ok(sql.startsWith("--"));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.ok(!/DROP TABLE|TRUNCATE TABLE|DELETE FROM/i.test(sql));
});

test("verified late or conflicting payments can be held without claiming they are paid", () => {
  assert.ok(sql.includes("'manual_review'"));
  assert.ok(sql.includes("manual_review_reason TEXT"));
  assert.ok(sql.includes("manual_review_reason IS NOT NULL"));
  assert.ok(sql.includes("char_length(manual_review_reason) BETWEEN 1 AND 160"));
  assert.ok(sql.includes("WHERE status = 'manual_review'"));
  assert.ok(!/UPDATE trapa_payment_orders SET status = 'paid'/i.test(sql));
});
