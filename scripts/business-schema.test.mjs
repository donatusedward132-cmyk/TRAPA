import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_discovery.sql", import.meta.url), "utf8");

test("business discovery migration is additive, explicit, and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
  assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS trapa_business_profiles"));
});

test("business profiles require an existing owner and safe bounded public fields", () => {
  assert.ok(sql.includes("owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT"));
  assert.ok(sql.includes("country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$')"));
  assert.ok(sql.includes("website_url IS NULL OR (char_length(website_url) <= 2048 AND website_url ~ '^https://"));
  assert.ok(sql.includes("listing_status TEXT NOT NULL DEFAULT 'draft'"));
  assert.ok(sql.includes("listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')"));
  assert.ok(sql.includes("verification_status TEXT NOT NULL DEFAULT 'unverified'"));
  assert.ok(sql.includes("trapa_business_verified_timestamp_consistency"));
});

test("categories and multiple product/service search terms are normalized", () => {
  assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS trapa_business_categories"));
  assert.ok(sql.includes("PRIMARY KEY (business_id, category_id)"));
  assert.ok(sql.includes("term_type IN ('product', 'service', 'keyword')"));
  assert.ok(sql.includes("trapa_business_search_terms_lookup_idx"));
});

test("public search indexes only published listings", () => {
  assert.ok(sql.includes("trapa_business_profiles_public_search_idx"));
  assert.ok(sql.includes("WHERE listing_status = 'published'"));
  assert.ok(sql.includes("trapa_business_profiles_published_location_idx"));
});

test("moderation history is retained as explicit actor/action events", () => {
  assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS trapa_business_moderation_events"));
  assert.ok(sql.includes("actor_type IN ('seller', 'founder', 'system')"));
  assert.ok(sql.includes("actor_user_id IS NULL"));
  assert.ok(sql.includes("trapa_business_moderation_actor_consistency"));
  assert.ok(sql.includes("correction_requested"));
  assert.ok(sql.includes("trapa_business_moderation_events_business_created_idx"));
});
