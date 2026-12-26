import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_global_business_listings.sql", import.meta.url), "utf8");

test("global listings migration is explicit, additive, and transaction-wrapped", () => {
  assert.match(sql, /^--[\\s\\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\\s*$/);
  assert.match(sql, /NOT applied automatically/i);
  assert.doesNotMatch(sql, /DROP\\s+TABLE|TRUNCATE\\s+TABLE|DELETE\\s+FROM/i);
});

test("business listings are owned by registered users and use controlled publication states", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\\(id\\) ON DELETE RESTRICT/);
  assert.match(sql, /status IN \\('draft', 'pending_review', 'published', 'rejected', 'suspended'\\)/);
  assert.match(sql, /verification_status IN \\('unverified', 'pending', 'verified', 'failed'\\)/);
  assert.match(sql, /status <> 'published' OR reviewed_at IS NOT NULL/);
});

test("worldwide listing fields and public contact data are bounded", () => {
  assert.match(sql, /country_code CHAR\\(2\\) NOT NULL/);
  assert.match(sql, /country_code ~ '\\^\\[A-Z\\]\\{2\\}\\$'/);
  assert.match(sql, /public_email TEXT/);
  assert.match(sql, /public_phone TEXT/);
  assert.match(sql, /website_url TEXT/);
  assert.match(sql, /contact_url TEXT/);
  assert.match(sql, /char_length\\(description\\) <= 5000/);
});

test("categories, moderation history, and public search indexes exist", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_categories/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_listing_categories/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_listing_reviews/);
  assert.match(sql, /trapa_business_listings_public_country_idx/);
  assert.match(sql, /trapa_business_listings_public_name_idx/);
  assert.match(sql, /trapa_business_listings_review_queue_idx/);
});
