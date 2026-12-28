import test from "node:test";
import assert from "node:assert/strict";
import {
  createBusinessDraft,
  updateBusinessDraft,
  submitBusinessDraft,
  listSellerBusinesses,
  searchPublishedBusinesses,
  listActiveBusinessCategories
} from "../worker/business-listing-repository.js";

function fakePool(rows = []) {
  const calls = [];
  return { calls, async query(sql, params) { calls.push({ sql, params }); return { rows, rowCount: rows.length }; } };
}

test("seller can create a validated draft with parameterized SQL", async () => {
  const pool = fakePool([{ id: "7", status: "draft" }]);
  const row = await createBusinessDraft(pool, "12", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "za", categoryName: "Fashion", categorySlug: "fashion",
    description: "Handmade bags", websiteUrl: "https://example.com"
  });
  assert.equal(row.status, "draft");
  assert.ok(pool.calls[0].sql.includes("SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft' FROM category"));
  assert.deepEqual(pool.calls[0].params.slice(0, 5), ["12", "Cape Bags", "cape-bags", "Handmade bags", "ZA"]);
});

test("draft validation rejects unsafe URLs and malformed identifiers", async () => {
  const pool = fakePool();
  await assert.rejects(() => createBusinessDraft(pool, "12", {
    businessName: "Bad Link", slug: "bad-link", countryCode: "ZA", categoryName: "Fashion", categorySlug: "fashion", websiteUrl: "javascript:alert(1)"
  }), /must start with http/);
  await assert.rejects(() => createBusinessDraft(pool, "12", {
    businessName: "Bad Slug", slug: "../admin", countryCode: "ZA", categoryName: "Fashion", categorySlug: "fashion"
  }), /slug/);
  assert.equal(pool.calls.length, 0);
});

test("seller submission only changes their own draft to pending review", async () => {
  const pool = fakePool([{ id: "4", status: "pending_review" }]);
  const row = await submitBusinessDraft(pool, "12", "4");
  assert.equal(row.status, "pending_review");
  assert.match(pool.calls[0].sql, /owner_user_id = \$2 AND status = 'draft'/);
});

test("seller list is owner-scoped and result limit is bounded", async () => {
  const pool = fakePool([]);
  await listSellerBusinesses(pool, "12", 1000);
  assert.match(pool.calls[0].sql, /WHERE l.owner_user_id = \$1/);
  assert.equal(pool.calls[0].params[1], 100);
});

test("public search exposes published listings only and bounds filters", async () => {
  const pool = fakePool([]);
  await searchPublishedBusinesses(pool, { query: "bag", countryCode: "za", categorySlug: "fashion", limit: 1000 });
  assert.match(pool.calls[0].sql, /l.status = 'published'/);
  assert.equal(pool.calls[0].params[1], "ZA");
  assert.equal(pool.calls[0].params[3], 50);
  await assert.rejects(() => searchPublishedBusinesses(pool, { countryCode: "ZAF" }), /country/);
});

test("seller can update only their own unpublished draft", async () => {
  const pool = fakePool([{ id: "7", business_name: "Cape Bags Updated", status: "draft" }]);
  const row = await updateBusinessDraft(pool, "12", "7", {
    businessName: "Cape Bags Updated", slug: "cape-bags-updated", countryCode: "GB", categoryName: "Fashion", categorySlug: "fashion",
    description: "Updated business description", websiteUrl: "https://example.org"
  });
  assert.equal(row.status, "draft");
  assert.ok(pool.calls[0].sql.includes("WHERE id = $1 AND owner_user_id = $2 AND status = 'draft'"));
  assert.match(pool.calls[0].sql, /AND EXISTS \(SELECT 1 FROM category\)/);
  assert.deepEqual(pool.calls[0].params.slice(0, 6), ["7", "12", "Cape Bags Updated", "cape-bags-updated", "Updated business description", "GB"]);
});

test("seller draft update rejects invalid input before database access", async () => {
  const pool = fakePool();
  await assert.rejects(() => updateBusinessDraft(pool, "12", "7", {
    businessName: "Bad", slug: "bad", countryCode: "GB", categoryName: "Fashion", categorySlug: "fashion", websiteUrl: "javascript:alert(1)"
  }), /must start with http/);
  assert.equal(pool.calls.length, 0);
});

test("seller draft update requires an existing active category", async () => {
  const pool = fakePool([{ id: "7", status: "draft" }]);
  await updateBusinessDraft(pool, "12", "7", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
    categoryName: "Fashion", categorySlug: "fashion"
  });
  assert.match(pool.calls[0].sql, /SELECT id FROM trapa_business_categories/);
  assert.match(pool.calls[0].sql, /is_active = TRUE/);
  assert.doesNotMatch(pool.calls[0].sql, /INSERT INTO trapa_business_categories/);
});


test("seller draft creation links the listing to an active category", async () => {
  const pool = fakePool([{ id: "9", status: "draft" }]);
  await createBusinessDraft(pool, "12", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
    categoryName: "Fashion", categorySlug: "fashion"
  });
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_categories/);
  assert.match(pool.calls[0].sql, /SELECT id FROM trapa_business_categories/);
  assert.match(pool.calls[0].sql, /is_active = TRUE/);
  assert.doesNotMatch(pool.calls[0].sql, /INSERT INTO trapa_business_categories/);
  assert.equal(pool.calls[0].params[11], "Fashion");
  assert.equal(pool.calls[0].params[12], "fashion");
});

test("seller cannot create a listing without a valid category", async () => {
  const pool = fakePool();
  await assert.rejects(() => createBusinessDraft(pool, "12", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
    categoryName: "Fashion", categorySlug: "../admin"
  }), /category/);
  assert.equal(pool.calls.length, 0);
});

test("public category list returns active categories in a bounded ordered query", async () => {
  const pool = fakePool([{ id: "2", name: "Fashion", slug: "fashion" }]);
  const rows = await listActiveBusinessCategories(pool, 1000);
  assert.equal(rows[0].slug, "fashion");
  assert.match(pool.calls[0].sql, /WHERE is_active = TRUE/);
  assert.match(pool.calls[0].sql, /ORDER BY name ASC/);
  assert.equal(pool.calls[0].params[0], 250);
});

test("seller listing creation saves product and service search terms", async () => {
  const pool = fakePool([{ id: "11", status: "draft" }]);
  await createBusinessDraft(pool, "12", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
    categoryName: "Fashion", categorySlug: "fashion",
    searchTerms: [{ term: "leather bags", type: "product" }, { term: "custom bag design", type: "service" }]
  });
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_search_terms/);
  assert.deepEqual(pool.calls[0].params[13], ["leather bags", "custom bag design"]);
  assert.deepEqual(pool.calls[0].params[14], ["product", "service"]);
});

test("seller listing search terms reject invalid types, duplicates and excessive entries", async () => {
  const pool = fakePool();
  const base = { businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA", categoryName: "Fashion", categorySlug: "fashion" };
  await assert.rejects(() => createBusinessDraft(pool, "12", { ...base, searchTerms: [{ term: "bags", type: "unknown" }] }), /type/);
  await assert.rejects(() => createBusinessDraft(pool, "12", { ...base, searchTerms: [{ term: "bags", type: "product" }, { term: "BAGS", type: "product" }] }), /duplicate/);
  await assert.rejects(() => createBusinessDraft(pool, "12", { ...base, searchTerms: Array.from({ length: 31 }, (_, i) => ({ term: "item " + i, type: "product" })) }), /30/);
  assert.equal(pool.calls.length, 0);
});

test("public business search also matches seller-provided product and service terms", async () => {
  const pool = fakePool([]);
  await searchPublishedBusinesses(pool, { query: "leather bag" });
  assert.match(pool.calls[0].sql, /trapa_business_listing_search_terms st/);
  assert.match(pool.calls[0].sql, /st.term ILIKE/);
  assert.match(pool.calls[0].sql, /l.status = 'published'/);
});

test("seller draft updates replace their existing product and service terms", async () => {
  const pool = fakePool([{ id: "7", status: "draft" }]);
  await updateBusinessDraft(pool, "12", "7", {
    businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
    categoryName: "Fashion", categorySlug: "fashion",
    searchTerms: [{ term: "travel bags", type: "product" }]
  });
  assert.match(pool.calls[0].sql, /DELETE FROM trapa_business_listing_search_terms/);
  assert.match(pool.calls[0].sql, /unnest\(\$15::text\[\], \$16::text\[\]\)/);
  assert.deepEqual(pool.calls[0].params[14], ["travel bags"]);
  assert.deepEqual(pool.calls[0].params[15], ["product"]);
});
