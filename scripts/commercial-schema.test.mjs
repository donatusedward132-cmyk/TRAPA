import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_commercial_business_directory.sql", import.meta.url), "utf8");

test("commercial listing migration is additive and transaction-wrapped", () => {
  assert.match(sql, /^--[\\s\\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\\s*$/);
  assert.doesNotMatch(sql, /DROP\\s+TABLE|TRUNCATE\\s+TABLE|DELETE\\s+FROM/i);
  assert.match(sql, /NOT applied automatically/i);
});

test("categories are reusable, hierarchical, and have safe slugs", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_categories/);
  assert.match(sql, /parent_id BIGINT REFERENCES trapa_business_categories\\(id\\) ON DELETE RESTRICT/);
  assert.match(sql, /slug TEXT NOT NULL UNIQUE/);
  assert.match(sql, /trapa_category_slug_format/);
});

test("business profiles are owned by an existing account and start unpublished", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\\(id\\) ON DELETE RESTRICT/);
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'draft'/);
  assert.match(sql, /'draft', 'pending_review', 'approved', 'rejected', 'suspended'/);
  assert.match(sql, /verification_status TEXT NOT NULL DEFAULT 'unverified'/);
  assert.match(sql, /trapa_business_verified_only_when_approved/);
});

test("public business search is restricted to approved records by its partial index", () => {
  assert.match(sql, /trapa_businesses_public_category_idx[\\s\\S]*?WHERE status = 'approved'/);
  assert.match(sql, /trapa_businesses_review_queue_idx[\\s\\S]*?WHERE status = 'pending_review'/);
});

test("business profiles validate country, text sizes, and secure website URLs", () => {
  assert.match(sql, /country_code ~ '\\^\[A-Z\]\{2\}\$'/);
  assert.match(sql, /char_length\\(btrim\\(name\\)\\) BETWEEN 2 AND 140/);
  assert.match(sql, /website_url IS NULL OR website_url ~ '\\^https:\\/\\/\[\^\[:space:\]\]\+\$'/);
});

test("offers support products and services with optional, paired currency prices", () => {
  assert.match(sql, /offer_type TEXT NOT NULL CHECK \\(offer_type IN \\('product', 'service'\\)\\)/);
  assert.match(sql, /price_amount NUMERIC\\(12, 2\\)/);
  assert.match(sql, /price_currency CHAR\\(3\\)/);
  assert.match(sql, /trapa_offer_price_currency_pair/);
  assert.match(sql, /price_currency ~ '\\^\[A-Z\]\{3\}\$'/);
  assert.match(sql, /UNIQUE \\(business_id, slug\\)/);
});

test("moderation decisions are auditable and business-owned", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_moderation_events/);
  assert.match(sql, /business_id BIGINT NOT NULL REFERENCES trapa_businesses\\(id\\) ON DELETE CASCADE/);
  assert.match(sql, /actor_user_id BIGINT REFERENCES trapa_users\\(id\\) ON DELETE SET NULL/);
  assert.match(sql, /trapa_business_moderation_events_business_idx/);
});

test("migration does not seed fabricated businesses or activate payment processing", () => {
  assert.doesNotMatch(sql, /INSERT INTO trapa_businesses|INSERT INTO trapa_business_offers/i);
  assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS trapa_payments|checkout|webhook/i);
});
