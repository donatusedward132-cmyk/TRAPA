import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_directory.sql", import.meta.url), "utf8");

test("business directory migration is transactional and does not run at startup", () => {
  assert.match(sql, /^BEGIN;/);
  assert.match(sql.trim(), /COMMIT;$/);
  assert.match(sql, /intentionally NOT applied automatically/i);
});

test("business profiles require country and moderation status", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_businesses/);
  assert.match(sql, /country_code CHAR\(2\) NOT NULL/);
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'pending'/);
  assert.match(sql, /'approved', 'suspended', 'rejected'/);
});

test("listings are linked to businesses and have safe approval and promotion states", () => {
  assert.match(sql, /business_id BIGINT NOT NULL REFERENCES trapa_businesses\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'pending'/);
  assert.match(sql, /'draft', 'pending', 'approved', 'paused', 'rejected'/);
  assert.match(sql, /promotion_status TEXT NOT NULL DEFAULT 'not_promoted'/);
  assert.match(sql, /'not_promoted', 'pending_payment', 'active', 'expired'/);
});

test("optional prices cannot exist without an explicit currency", () => {
  assert.match(sql, /price_amount NUMERIC\(14,2\)/);
  assert.match(sql, /currency CHAR\(3\)/);
  assert.match(sql, /CHECK \(\(price_amount IS NULL AND currency IS NULL\) OR \(price_amount IS NOT NULL AND currency IS NOT NULL\)\)/);
});

test("public discovery and search indexes are present", () => {
  assert.match(sql, /trapa_businesses_public_status_idx/);
  assert.match(sql, /trapa_business_listings_public_search_idx/);
  assert.match(sql, /trapa_business_listings_terms_idx/);
});
