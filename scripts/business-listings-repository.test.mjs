import test from "node:test";
import assert from "node:assert/strict";
import {
  validateBusinessListing,
  createBusinessListing,
  updateBusinessListing,
  submitBusinessListing,
  listOwnerBusinessListings,
  listActiveBusinessCategories,
  searchPublishedBusinessListings
} from "../worker/business-listings.js";

const valid = {
  businessName: "  Cape Town Bags & More ",
  countryCode: "za",
  description: "Quality everyday bags",
  city: "Cape Town",
  websiteUrl: "https://example.com"
};

function fakePool(handler) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params) || { rows: [], rowCount: 0 };
    }
  };
}

test("normalizes a global business listing and derives a URL-safe slug", () => {
  const listing = validateBusinessListing(valid);
  assert.equal(listing.businessName, "Cape Town Bags & More");
  assert.equal(listing.slug, "cape-town-bags-more");
  assert.equal(listing.countryCode, "ZA");
  assert.equal(listing.city, "Cape Town");
  assert.equal(listing.websiteUrl, "https://example.com/");
});

test("rejects invalid country, unsafe slug, malformed URLs and oversized text", () => {
  assert.throws(() => validateBusinessListing({ ...valid, countryCode: "South Africa" }), /country code/);
  assert.throws(() => validateBusinessListing({ ...valid, slug: "../admin" }), /slug/);
  assert.throws(() => validateBusinessListing({ ...valid, websiteUrl: "javascript:alert(1)" }), /website URL/);
  assert.throws(() => validateBusinessListing({ ...valid, description: "x".repeat(3001) }), /description/);
});

test("creates a new listing as a draft owned by the authenticated user", async () => {
  const pool = fakePool(sql => sql.includes("INSERT INTO trapa_business_listings")
    ? { rows: [{ id: 5, owner_user_id: "42", listing_status: "draft" }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  const row = await createBusinessListing(pool, "42", valid);
  assert.equal(row.owner_user_id, "42");
  assert.equal(row.listing_status, "draft");
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listings/);
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_audit/);
  assert.match(pool.calls[0].sql, /'created'/);
  assert.equal(pool.calls[0].params[0], "42");
});

test("updates are scoped to the seller and only editable draft or rejected listings", async () => {
  const pool = fakePool(sql => ({ rows: sql.includes("UPDATE trapa_business_listings") ? [{ id: 5, listing_status: "draft" }] : [], rowCount: 1 }));
  const row = await updateBusinessListing(pool, "42", "5", valid);
  assert.equal(row.listing_status, "draft");
  assert.match(pool.calls[0].sql, /id = \$1 AND owner_user_id = \$2 AND listing_status IN \('draft', 'rejected'\)/);
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_audit/);
  assert.match(pool.calls[0].sql, /'updated'/);
  assert.match(pool.calls[0].sql, /prior\.listing_status/);
});

test("submitting a listing moves only its owner's draft into review", async () => {
  const pool = fakePool(sql => ({ rows: [{ id: 5, listing_status: "pending_review" }], rowCount: 1 }));
  const row = await submitBusinessListing(pool, "42", "5");
  assert.equal(row.listing_status, "pending_review");
  assert.match(pool.calls[0].sql, /owner_user_id = \$2 AND listing_status = 'draft'/);
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_audit/);
  assert.match(pool.calls[0].sql, /'submitted'/);
});

test("seller dashboard lists only the authenticated owner's listings", async () => {
  const pool = fakePool(sql => ({ rows: [{ id: 5, business_name: "Cape Town Bags" }], rowCount: 1 }));
  const rows = await listOwnerBusinessListings(pool, "42");
  assert.equal(rows.length, 1);
  assert.match(pool.calls[0].sql, /WHERE owner_user_id = \$1/);
  assert.deepEqual(pool.calls[0].params, ["42"]);
});

test("active marketplace categories are listed in alphabetical order", async () => {
  const pool = fakePool(sql => ({ rows: [{ id: "2", name: "Bags & Luggage" }], rowCount: 1 }));
  const rows = await listActiveBusinessCategories(pool);
  assert.equal(rows[0].name, "Bags & Luggage");
  assert.match(pool.calls[0].sql, /is_active = TRUE ORDER BY name ASC/);
});

test("public search can return published listings only and uses parameterized filters", async () => {
  const pool = fakePool(sql => ({ rows: [{ id: 5, listing_status: "published" }], rowCount: 1 }));
  const rows = await searchPublishedBusinessListings(pool, { query: "bags", countryCode: "za", categoryId: 2, limit: 10 });
  assert.equal(rows.length, 1);
  assert.match(pool.calls[0].sql, /listing_status = 'published'/);
  assert.match(pool.calls[0].sql, /plainto_tsquery/);
  assert.deepEqual(pool.calls[0].params, ["bags", "ZA", "2", 10]);
});

test("public search rejects invalid filters and excessive result limits", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => searchPublishedBusinessListings(pool, { countryCode: "South Africa" }), /country code/);
  await assert.rejects(() => searchPublishedBusinessListings(pool, { categoryId: "all" }), /business category/);
  await assert.rejects(() => searchPublishedBusinessListings(pool, { limit: 500 }), /search limit/);
  assert.equal(pool.calls.length, 0);
});
