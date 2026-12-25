import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_listings.sql", import.meta.url), "utf8");

test("business listing migration is additive and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("seller-owned listings reference existing verified accounts without cascading deletion", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /trapa_business_owner_updated_idx/);
});

test("listing content and worldwide location fields are bounded", () => {
  assert.match(sql, /business_name TEXT NOT NULL CHECK/);
  assert.match(sql, /category TEXT NOT NULL CHECK/);
  assert.match(sql, /country_code CHAR\(2\) NOT NULL CHECK \(country_code ~ '\^\[A-Z\]\{2\}\$'\)/);
  assert.match(sql, /city TEXT NOT NULL CHECK/);
  assert.match(sql, /description TEXT NOT NULL DEFAULT '' CHECK/);
});

test("public listings require moderation and only approved states are searchable", () => {
  assert.match(sql, /'draft', 'pending_review', 'published', 'rejected', 'suspended'/);
  assert.match(sql, /status <> 'pending_review' OR submitted_at IS NOT NULL/);
  assert.match(sql, /status <> 'published' OR reviewed_at IS NOT NULL/);
  assert.match(sql, /WHERE status = 'published'/);
  assert.match(sql, /trapa_business_review_queue_idx/);
});

test("verification cannot be claimed without a method and timestamp", () => {
  assert.match(sql, /'unverified', 'pending', 'verified', 'rejected'/);
  assert.match(sql, /verification_status <> 'verified' OR \(verified_at IS NOT NULL AND verification_method IS NOT NULL\)/);
});

test("search is indexed and uses business, category, location, and description text", () => {
  assert.match(sql, /search_document TSVECTOR GENERATED ALWAYS AS/);
  assert.match(sql, /USING GIN \(search_document\)/);
  assert.match(sql, /coalesce\(business_name/);
  assert.match(sql, /coalesce\(category/);
  assert.match(sql, /coalesce\(city/);
  assert.match(sql, /coalesce\(description/);
});

test("listing moderation history is auditable and bounded", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_listing_audit/);
  assert.match(sql, /actor_user_id BIGINT REFERENCES trapa_users\(id\) ON DELETE SET NULL/);
  assert.match(sql, /jsonb_typeof\(details\) = 'object'/);
  assert.match(sql, /trapa_business_audit_listing_idx/);
});
