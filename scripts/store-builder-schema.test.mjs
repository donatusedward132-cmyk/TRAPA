import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_business_store_builder.sql", import.meta.url), "utf8");

test("store builder migration is explicit, transactional and non-destructive", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("stores belong to verified customer accounts and have safe publication states", () => {
  assert.match(sql, /owner_user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /slug TEXT NOT NULL UNIQUE/);
  assert.match(sql, /trapa_store_slug_format/);
  assert.match(sql, /status IN \('draft', 'published', 'suspended'\)/);
  assert.match(sql, /trapa_stores_owner_updated_idx/);
});

test("catalogue uses bounded text and integer minor-unit prices", () => {
  assert.match(sql, /price_minor BIGINT NOT NULL/);
  assert.match(sql, /price_minor BETWEEN 0 AND 100000000000/);
  assert.match(sql, /currency ~ '\^\[A-Z\]\{3\}\$'/);
  assert.match(sql, /status IN \('active', 'hidden', 'archived'\)/);
  assert.match(sql, /trapa_store_products_store_status_idx/);
});

test("customer enquiries require a reply contact and constrain personal data", () => {
  assert.match(sql, /customer_contact TEXT NOT NULL/);
  assert.match(sql, /char_length\(btrim\(customer_contact\)\) BETWEEN 3 AND 254/);
  assert.match(sql, /char_length\(message\) <= 1500/);
  assert.match(sql, /status IN \('new', 'in_progress', 'closed', 'spam'\)/);
  assert.match(sql, /trapa_store_enquiries_store_created_idx/);
});

test("enquiry line items preserve a price and product-name snapshot", () => {
  assert.match(sql, /product_name_snapshot TEXT NOT NULL/);
  assert.match(sql, /unit_price_minor_snapshot BIGINT NOT NULL/);
  assert.match(sql, /product_id BIGINT REFERENCES trapa_store_products\(id\) ON DELETE SET NULL/);
  assert.match(sql, /quantity BETWEEN 1 AND 1000/);
});

test("store-owned customer data cascades only with its parent store or enquiry", () => {
  assert.match(sql, /store_id BIGINT NOT NULL REFERENCES trapa_stores\(id\) ON DELETE CASCADE/);
  assert.match(sql, /enquiry_id BIGINT NOT NULL REFERENCES trapa_store_enquiries\(id\) ON DELETE CASCADE/);
});
