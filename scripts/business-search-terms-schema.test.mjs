import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/004_business_search_terms.sql", import.meta.url), "utf8");

test("search terms migration is additive and transaction wrapped", () => {
  assert.ok(sql.startsWith("-- TRAPA searchable product and service terms."));
  assert.ok(sql.includes("BEGIN;"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
  assert.doesNotMatch(sql, /DROP\\s+TABLE|TRUNCATE\\s+TABLE|DELETE\\s+FROM/i);
  assert.ok(sql.includes("REFERENCES trapa_business_listings(id) ON DELETE CASCADE"));
});

test("search terms have bounded types, length, and lookup index", () => {
  assert.ok(sql.includes("term_type IN ('product', 'service', 'keyword')"));
  assert.ok(sql.includes("char_length(btrim(term)) BETWEEN 2 AND 100"));
  assert.ok(sql.includes("trapa_business_listing_search_terms_lookup_idx"));
});
