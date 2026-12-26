import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_listings.sql", import.meta.url), "utf8");

test("business listing migration is explicit, additive, and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?NOT applied automatically[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("seller listings are owned by existing TRAPA accounts", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /trapa_business_listings_owner_updated_idx/);
});

test("business identity, location, contact fields, and public URLs are bounded", () => {
  for (const field of ["business_name", "slug", "description", "category", "country_code", "city"]) {
    assert.match(sql, new RegExp(field + "\\s"));
  }
  assert.match(sql, /country_code CHAR\(2\) NOT NULL CHECK \(country_code ~ '\^\[A-Z\]\{2\}\$'\)/);
  assert.match(sql, /website_url IS NULL OR \(char_length\(website_url\) <= 2048 AND website_url ~\* '\^https\?:\/\/'\)/);
  assert.match(sql, /contact_url IS NULL OR \(char_length\(contact_url\) <= 2048 AND contact_url ~\* '\^https\?:\/\/'\)/);
  assert.match(sql, /char_length\(description\) <= 3000/);
});

test("public listings require explicit moderation approval", () => {
  assert.match(sql, /status IN \('draft', 'pending_review', 'approved', 'rejected', 'suspended'\)/);
  assert.match(sql, /CHECK \(status <> 'approved' OR reviewed_at IS NOT NULL\)/);
  assert.match(sql, /WHERE status = 'approved'/);
  assert.match(sql, /trapa_business_listings_public_search_idx/);
});

test("search and category indexes support global discovery", () => {
  assert.match(sql, /search_document TSVECTOR GENERATED ALWAYS/);
  assert.match(sql, /USING GIN \(search_document\)/);
  assert.match(sql, /trapa_business_listings_category_country_idx/);
});

test("moderation actions are auditable and tied to listing records", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_listing_audit/);
  assert.match(sql, /listing_id BIGINT NOT NULL REFERENCES trapa_business_listings\(id\) ON DELETE CASCADE/);
  assert.match(sql, /actor_user_id BIGINT REFERENCES trapa_users\(id\) ON DELETE SET NULL/);
  assert.match(sql, /event_type IN \([\s\S]*?'created', 'edited', 'submitted', 'approved', 'rejected', 'suspended', 'reinstated'[\s\S]*?\)/);
  assert.match(sql, /octet_length\(details::text\) <= 8000/);
});
