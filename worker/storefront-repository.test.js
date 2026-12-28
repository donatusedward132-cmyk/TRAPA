import test from "node:test";
import assert from "node:assert/strict";
import {
  createBusinessStorefront,
  listOwnerStorefronts,
  createBusinessListing,
  listPublicStorefronts,
  getPublicStorefront,
  publishBusinessStorefront,
  publishBusinessListing
} from "./storefront-repository.js";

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

const validBusiness = {
  businessName: "Don's Fragrance Store",
  category: "Beauty & personal care",
  tagline: "Everyday fragrance",
  description: "Perfumes and gifts.",
  countryCode: "ZA",
  currencyCode: "ZAR",
  whatsappNumber: "27820000000",
  websiteUrl: "https://example.com",
  locationText: "Durban"
};

test("creates an account-owned storefront with a normalized slug and approved currency", async () => {
  const pool = fakePool(sql => sql.includes("INSERT INTO trapa_businesses")
    ? { rows: [{ id: "7", slug: "don-s-fragrance-store", status: "draft", currency_code: "ZAR" }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  const result = await createBusinessStorefront(pool, "42", validBusiness);
  assert.equal(result.slug, "don-s-fragrance-store");
  assert.equal(result.status, "draft");
  assert.equal(pool.calls[0].params[0], "42");
  assert.equal(pool.calls[0].params[7], "ZAR");
  assert.match(pool.calls[0].sql, /owner_user_id/);
});

test("rejects malformed account identifiers before database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => createBusinessStorefront(pool, "not-an-id", validBusiness), /account owner/);
  assert.equal(pool.calls.length, 0);
});

test("rejects unapproved currencies, invalid country codes and insecure websites before database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => createBusinessStorefront(pool, "42", { ...validBusiness, currencyCode: "NGN" }), /Unsupported currency/);
  await assert.rejects(() => createBusinessStorefront(pool, "42", { ...validBusiness, currencyCode: "CAD" }), /Unsupported currency/);
  await assert.rejects(() => createBusinessStorefront(pool, "42", { ...validBusiness, countryCode: "Nigeria" }), /two-letter ISO/);
  await assert.rejects(() => createBusinessStorefront(pool, "42", { ...validBusiness, websiteUrl: "http://example.com" }), /HTTPS/);
  assert.equal(pool.calls.length, 0);
});

test("owner storefront listing is scoped to the authenticated account", async () => {
  const pool = fakePool(() => ({ rows: [{ id: "3", slug: "my-shop" }], rowCount: 1 }));
  await listOwnerStorefronts(pool, "99");
  assert.match(pool.calls[0].sql, /WHERE owner_user_id = \$1/);
  assert.deepEqual(pool.calls[0].params, ["99"]);
});

test("listing creation is owner-scoped and rejects unverified image URLs", async () => {
  const pool = fakePool(() => ({ rows: [{ id: "11", business_id: "7", title: "Perfume" }], rowCount: 1 }));
  const result = await createBusinessListing(pool, "42", "7", {
    title: "Perfume", description: "Fresh fragrance", priceAmount: 25,
    currencyCode: "GBP"
  });
  assert.equal(result.id, "11");
  assert.match(pool.calls[0].sql, /owner_user_id = \$2/);
  assert.match(pool.calls[0].sql, /status <> 'suspended'/);
  assert.deepEqual(pool.calls[0].params.slice(0, 2), ["7", "42"]);
  await assert.rejects(() => createBusinessListing(pool, "42", "7", {
    title: "Perfume", currencyCode: "USD", imageUrl: "https://images.example/item.jpg"
  }), /image uploads are not available yet/);
  await assert.rejects(() => createBusinessListing(pool, "42", "7", {
    title: "Perfume", currencyCode: "USD", imageUrl: "data:image/png;base64,AAAA"
  }), /image uploads are not available yet/);
  await assert.rejects(() => createBusinessListing(pool, "42", "7", {
    title: "Perfume", currencyCode: "NGN"
  }), /Unsupported currency/);
  await assert.rejects(() => createBusinessListing(pool, "42", "7", {
    title: "Perfume", currencyCode: "USD", priceAmount: -1
  }), /non-negative/);
  assert.equal(pool.calls.length, 1);
});

test("public discovery queries only published businesses with bounded filters", async () => {
  const pool = fakePool(() => ({ rows: [{ slug: "shop-one" }], rowCount: 1 }));
  await listPublicStorefronts(pool, { query: "perfume", countryCode: "ZA", category: "Beauty" });
  assert.match(pool.calls[0].sql, /b\.status = 'published'/);
  assert.match(pool.calls[0].sql, /EXISTS \(/);
  assert.match(pool.calls[0].sql, /l\.title ILIKE/);
  assert.match(pool.calls[0].sql, /b\.category ILIKE/);
  assert.deepEqual(pool.calls[0].params, ["perfume", "ZA", "Beauty"]);
  await assert.rejects(() => listPublicStorefronts(pool, { countryCode: "ZAF" }), /two-letter ISO/);
});

test("public storefront lookup rejects malformed slugs and hides unpublished stores", async () => {
  const pool = fakePool(sql => sql.includes("FROM trapa_businesses")
    ? { rows: [{ id: "7", slug: "shop-one" }], rowCount: 1 }
    : { rows: [{ id: "11", title: "Perfume" }], rowCount: 1 });
  assert.equal(await getPublicStorefront(pool, "../private"), null);
  assert.equal(pool.calls.length, 0);
  const result = await getPublicStorefront(pool, "shop-one");
  assert.equal(result.listings[0].title, "Perfume");
  assert.match(pool.calls[0].sql, /status = 'published'/);
  assert.match(pool.calls[1].sql, /status = 'published'/);
});


test("storefront publishing is restricted to its owner and excludes suspended stores", async () => {
  const pool = fakePool((sql) => ({ rows: [{ id: "7", slug: "my-shop", status: "published" }], rowCount: 1 }));
  const result = await publishBusinessStorefront(pool, "42", "7");
  assert.equal(result.status, "published");
  assert.match(pool.calls[0].sql, /WHERE id = \$1 AND owner_user_id = \$2 AND status <> 'suspended'/);
  assert.match(pool.calls[0].sql, /published_at = COALESCE\(published_at, NOW\(\)\)/);
  assert.deepEqual(pool.calls[0].params, ["7", "42"]);
  await assert.rejects(() => publishBusinessStorefront(pool, "bad", "7"), /account owner/);
  assert.equal(pool.calls.length, 1);
});

test("a listing can be published only by its owner after the storefront is published", async () => {
  const pool = fakePool(() => ({ rows: [{ id: "11", status: "published" }], rowCount: 1 }));
  const result = await publishBusinessListing(pool, "42", "7", "11");
  assert.equal(result.status, "published");
  assert.match(pool.calls[0].sql, /b\.owner_user_id = \$3/);
  assert.match(pool.calls[0].sql, /b\.status = 'published'/);
  assert.match(pool.calls[0].sql, /l\.status <> 'archived'/);
  assert.deepEqual(pool.calls[0].params, ["11", "7", "42"]);
  await assert.rejects(() => publishBusinessListing(pool, "42", "../7", "11"), /Invalid business listing/);
  assert.equal(pool.calls.length, 1);
});
