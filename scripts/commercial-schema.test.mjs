import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_commercial_business_directory.sql", import.meta.url), "utf8");

test("commercial listing migration is additive and transaction-wrapped", () => {
  assert.ok(sql.startsWith("-- TRAPA commercial marketplace"));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.ok(sql.includes("NOT applied automatically"));
  for (const forbidden of ["DROP TABLE", "TRUNCATE TABLE", "DELETE FROM"]) assert.ok(!sql.toUpperCase().includes(forbidden));
});

test("categories are reusable, hierarchical, and have safe slugs", () => {
  for (const fragment of ["CREATE TABLE IF NOT EXISTS trapa_business_categories","parent_id BIGINT REFERENCES trapa_business_categories(id) ON DELETE RESTRICT","slug TEXT NOT NULL UNIQUE","trapa_category_slug_format"]) assert.ok(sql.includes(fragment), fragment);
});

test("business profiles are owned by an existing account and start unpublished", () => {
  for (const fragment of ["owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT","status TEXT NOT NULL DEFAULT 'draft'","'draft', 'pending_review', 'approved', 'rejected', 'suspended'","verification_status TEXT NOT NULL DEFAULT 'unverified'","trapa_business_verified_only_when_approved"]) assert.ok(sql.includes(fragment), fragment);
});

test("public business search and review queue have separate partial indexes", () => {
  for (const fragment of ["trapa_businesses_public_category_idx","ON trapa_businesses (category_id, country_code, city, name)","WHERE status = 'approved'","trapa_businesses_review_queue_idx","WHERE status = 'pending_review'"]) assert.ok(sql.includes(fragment), fragment);
});

test("business profiles validate country, text sizes, and secure website URLs", () => {
  for (const fragment of ["country_code ~ '^[A-Z]{2}$'","char_length(btrim(name)) BETWEEN 2 AND 140","website_url IS NULL OR website_url ~ '^https://[^[:space:]]+$'"]) assert.ok(sql.includes(fragment), fragment);
});

test("offers support products and services with optional, paired currency prices", () => {
  for (const fragment of ["offer_type TEXT NOT NULL CHECK (offer_type IN ('product', 'service'))","price_amount NUMERIC(12, 2)","price_currency CHAR(3)","trapa_offer_price_currency_pair","price_currency ~ '^[A-Z]{3}$'","UNIQUE (business_id, slug)"]) assert.ok(sql.includes(fragment), fragment);
});

test("moderation decisions are auditable and business-owned", () => {
  for (const fragment of ["CREATE TABLE IF NOT EXISTS trapa_business_moderation_events","business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE","actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL","trapa_business_moderation_events_business_idx"]) assert.ok(sql.includes(fragment), fragment);
});

test("migration does not seed fabricated businesses or activate payment processing", () => {
  assert.ok(!sql.includes("INSERT INTO trapa_businesses"));
  assert.ok(!sql.includes("INSERT INTO trapa_business_offers"));
  assert.ok(!sql.includes("CREATE TABLE IF NOT EXISTS trapa_payments"));
  assert.ok(!sql.toLowerCase().includes("webhook"));
});
