import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/002_business_storefronts.sql", import.meta.url), "utf8");

test("storefront migration is explicit, transaction-wrapped and non-destructive", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
  assert.match(sql, /Requires migration 001_user_accounts_and_projects\.sql/);
});

test("each business belongs to an existing account and has a unique public slug", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /slug TEXT NOT NULL UNIQUE/);
  assert.match(sql, /trapa_business_slug_format/);
  assert.match(sql, /trapa_businesses_owner_updated_idx/);
});

test("business and listing currency allowlist is exactly USD, EUR, GBP and ZAR", () => {
  const currencyChecks = [...sql.matchAll(/currency_code CHAR\(3\) NOT NULL CHECK \(currency_code IN \(([^)]+)\)\)/g)];
  assert.equal(currencyChecks.length, 2);
  for (const match of currencyChecks) {
    assert.deepEqual(
      [...match[1].matchAll(/'([A-Z]{3})'/g)].map(item => item[1]),
      ["USD", "EUR", "GBP", "ZAR"]
    );
    assert.doesNotMatch(match[1], /NGN/);
  }
});

test("only published businesses and listings are indexed for public discovery", () => {
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'draft' CHECK \(status IN \('draft', 'published', 'suspended'\)\)/);
  assert.match(sql, /status <> 'published' OR published_at IS NOT NULL/);
  assert.match(sql, /WHERE status = 'published'/);
  assert.match(sql, /status TEXT NOT NULL DEFAULT 'draft' CHECK \(status IN \('draft', 'published', 'archived'\)\)/);
});

test("listing records are business-owned and validate prices and HTTPS image URLs", () => {
  assert.match(sql, /business_id BIGINT NOT NULL REFERENCES trapa_businesses\(id\) ON DELETE CASCADE/);
  assert.match(sql, /price_amount NUMERIC\(18, 3\) CHECK \(price_amount IS NULL OR price_amount >= 0\)/);
  assert.match(sql, /trapa_listing_image_https CHECK \(image_url = '' OR image_url ~ '\^https:\/\/'\)/);
  assert.match(sql, /trapa_business_listings_public_idx/);
});
