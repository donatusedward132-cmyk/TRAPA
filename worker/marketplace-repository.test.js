import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMarketplaceSearchParams,
  searchPublishedBusinesses,
  listActiveMarketplaceCategories
} from "./marketplace-repository.js";

test("marketplace filters normalize country and cap result count", () => {
  const filters = parseMarketplaceSearchParams(new URLSearchParams("q=leather%20bag&country=za&city=Durban&limit=500"));
  assert.deepEqual(filters, {
    q: "leather bag",
    country: "ZA",
    city: "Durban",
    category: "",
    limit: 30
  });
});

test("marketplace filters reject invalid country and category", () => {
  assert.throws(() => parseMarketplaceSearchParams(new URLSearchParams("country=ZAF")), /two-letter/);
  assert.throws(() => parseMarketplaceSearchParams(new URLSearchParams("category=bad%20slug")), /Category/);
});

test("public search matches business text and published product text without exposing unpublished listings", async () => {
  let captured;
  const pool = {
    async query(sql, values) {
      captured = { sql, values };
      return { rows: [{ id: "1", name: "Public shop", products: [] }] };
    }
  };
  const filters = parseMarketplaceSearchParams(new URLSearchParams("q=bag&country=ZA&city=Durban&category=retail"));
  const rows = await searchPublishedBusinesses(pool, filters);
  assert.equal(rows.length, 1);
  assert.match(captured.sql, /b\.listing_status = 'published'/);
  assert.match(captured.sql, /b\.search_document @@ plainto_tsquery/);
  assert.match(captured.sql, /EXISTS \(SELECT 1 FROM trapa_business_products sp/);
  assert.match(captured.sql, /sp\.product_status = 'published'/);
  assert.match(captured.sql, /sp\.search_document @@ plainto_tsquery/);
  assert.match(captured.sql, /sp_rank\.product_status = 'published'/);
  assert.match(captured.sql, /product_status = 'published'/);
  assert.doesNotMatch(captured.sql, /bag|Durban|retail/);
  assert.deepEqual(captured.values, ["bag", "ZA", "%Durban%", "retail", 20]);
});

test("category list returns only active categories", async () => {
  let capturedSql = "";
  const pool = {
    async query(sql) {
      capturedSql = sql;
      return { rows: [{ slug: "retail", name: "Retail" }] };
    }
  };
  const rows = await listActiveMarketplaceCategories(pool);
  assert.equal(rows[0].slug, "retail");
  assert.match(capturedSql, /is_active = TRUE/);
});

test("marketplace repository fails closed without a database pool", async () => {
  await assert.rejects(() => searchPublishedBusinesses(null, { limit: 20 }), /database is unavailable/);
  await assert.rejects(() => listActiveMarketplaceCategories(null), /database is unavailable/);
});
