import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_discovery.sql", import.meta.url), "utf8");

test("business discovery migration is additive, explicit, and transaction-wrapped", () => {
  assert.match(sql, /^--[\\s\\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\\s*$/);
  assert.doesNotMatch(sql, /DROP\\s+TABLE|TRUNCATE\\s+TABLE|DELETE\\s+FROM/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_profiles/);
});

test("business profiles require an existing owner and safe bounded public fields", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\\(id\\) ON DELETE RESTRICT/);
  assert.match(sql, /country_code CHAR\\(2\\) NOT NULL CHECK \\(country_code ~ '\\^\\[A-Z\\]\\{2\\\\}\\$'\\)/);
  assert.match(sql, /website_url IS NULL OR \\(char_length\\(website_url\\) <= 2048 AND website_url ~ '\\^https:\/\//);
  assert.match(sql, /listing_status TEXT NOT NULL DEFAULT 'draft'/);
  assert.match(sql, /listing_status IN \\('draft', 'pending_review', 'published', 'rejected', 'suspended'\\)/);
  assert.match(sql, /verification_status TEXT NOT NULL DEFAULT 'unverified'/);
  assert.match(sql, /trapa_business_verified_timestamp_consistency/);
});

test("categories and multiple product/service search terms are normalized", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_categories/);
  assert.match(sql, /PRIMARY KEY \\(business_id, category_id\\)/);
  assert.match(sql, /term_type IN \\('product', 'service', 'keyword'\\)/);
  assert.match(sql, /trapa_business_search_terms_lookup_idx/);
});

test("public search indexes only published listings", () => {
  assert.match(sql, /trapa_business_profiles_public_search_idx/);
  assert.match(sql, /WHERE listing_status = 'published'/);
  assert.match(sql, /trapa_business_profiles_published_location_idx/);
});

test("moderation history is retained as explicit actor/action events", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_moderation_events/);
  assert.match(sql, /actor_type IN \\('seller', 'founder', 'system'\\)/);
  assert.match(sql, /actor_user_id IS NULL/);
  assert.match(sql, /trapa_business_moderation_actor_consistency/);
  assert.match(sql, /correction_requested/);
  assert.match(sql, /trapa_business_moderation_events_business_created_idx/);
});
