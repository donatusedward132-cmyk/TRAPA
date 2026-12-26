import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_listings.sql", import.meta.url), "utf8");

test("business listing migration is additive and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("categories have unique names and URL-safe slugs", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_categories/);
  assert.match(sql, /name TEXT NOT NULL UNIQUE/);
  assert.match(sql, /slug TEXT NOT NULL UNIQUE/);
});

test("business listings belong to an account and store global directory details", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /country_code CHAR\(2\) NOT NULL/);
  assert.match(sql, /website_url TEXT/);
  assert.match(sql, /contact_url TEXT/);
  assert.match(sql, /category_id BIGINT REFERENCES trapa_business_categories\(id\) ON DELETE RESTRICT/);
});

test("only moderated publication states are represented and verification is explicit", () => {
  assert.match(sql, /listing_status IN \('draft', 'pending_review', 'published', 'rejected', 'suspended'\)/);
  assert.match(sql, /verification_status IN \('unverified', 'pending', 'verified', 'rejected'\)/);
  assert.match(sql, /verification_method TEXT/);
  assert.match(sql, /'business_registry', 'domain_control', 'business_phone', 'document_review', 'in_person'/);
  assert.match(sql, /verification_status = 'verified' AND verified_at IS NOT NULL AND verification_method IS NOT NULL/);
  assert.match(sql, /verification_status <> 'verified' AND verified_at IS NULL AND verification_method IS NULL/);
  assert.match(sql, /listing_status <> 'published' OR published_at IS NOT NULL/);
});

test("search and moderation queues have dedicated indexes", () => {
  assert.match(sql, /search_document TSVECTOR GENERATED ALWAYS/);
  assert.match(sql, /USING GIN \(search_document\)/);
  assert.match(sql, /WHERE listing_status = 'published'/);
  assert.match(sql, /WHERE listing_status = 'pending_review'/);
});

test("listing moderation changes have an audit trail", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_business_listing_audit/);
  assert.match(sql, /listing_id BIGINT NOT NULL REFERENCES trapa_business_listings\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /action IN \('created', 'updated', 'submitted', 'approved', 'rejected', 'suspended', 'reinstated', 'claimed'\)/);
});

test("verification method is restricted to documented evidence types", () => {
  assert.match(sql, /CHECK \(verification_method IS NULL OR verification_method IN/);
  assert.doesNotMatch(sql, /verification_method TEXT[^;]*DEFAULT/i);
});
