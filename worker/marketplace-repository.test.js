import test from "node:test";
import assert from "node:assert/strict";
import {
  createBusinessProfile,
  createBusinessListing,
  publishBusinessListing,
  searchPublicListings,
  listOwnerBusinesses,
  listOwnerListings
} from "./marketplace-repository.js";

function fakePool(rows = []) {
  const calls = [];
  return {
    calls,
    async query(sql, values) {
      calls.push({ sql, values });
      return { rows };
    }
  };
}

test("business profiles are created for the authenticated owner only", async () => {
  const pool = fakePool([{ id: "12", status: "draft" }]);
  const result = await createBusinessProfile(pool, "7", {
    name: "Durban Bags",
    slug: "durban-bags",
    countryCode: "ZA",
    city: "Durban",
    websiteUrl: "https://example.com"
  });
  assert.equal(result.id, "12");
  assert.match(pool.calls[0].sql, /owner_user_id/);
  assert.equal(pool.calls[0].values[0], "7");
  assert.equal(pool.calls[0].values[4], "ZA");
});

test("business profile rejects unsafe website protocols", async () => {
  const pool = fakePool();
  await assert.rejects(
    createBusinessProfile(pool, "7", {
      name: "Test Shop", slug: "test-shop", countryCode: "ZA",
      websiteUrl: "javascript:alert(1)"
    }),
    /Invalid website URL/
  );
  assert.equal(pool.calls.length, 0);
});

test("listing creation is scoped to its owning business and starts as a draft", async () => {
  const pool = fakePool([{ id: "20", status: "draft" }]);
  await createBusinessListing(pool, "7", "12", {
    title: "Leather Travel Bag",
    slug: "leather-travel-bag",
    listingType: "product",
    category: "Bags",
    priceAmount: "799.00",
    currency: "ZAR"
  });
  assert.match(pool.calls[0].sql, /b\.owner_user_id = \$2/);
  assert.match(pool.calls[0].sql, /b\.status <> 'suspended'/);
  assert.equal(pool.calls[0].values[0], "12");
  assert.equal(pool.calls[0].values[1], "7");
  assert.equal(pool.calls[0].values[7], "799.00");
  assert.equal(pool.calls[0].values[8], "ZAR");
});

test("listing creation rejects unsupported currencies", async () => {
  const pool = fakePool();
  await assert.rejects(
    createBusinessListing(pool, "7", "12", {
      title: "Bag", slug: "bag", listingType: "product",
      category: "Bags", priceAmount: 10, currency: "NGN"
    }),
    /Unsupported currency/
  );
  assert.equal(pool.calls.length, 0);
});

test("publishing requires an active, verified business owned by the account", async () => {
  const pool = fakePool([]);
  await publishBusinessListing(pool, "7", "20");
  assert.match(pool.calls[0].sql, /b\.owner_user_id = \$2/);
  assert.match(pool.calls[0].sql, /b\.status = 'active'/);
  assert.match(pool.calls[0].sql, /b\.verification_status = 'verified'/);
});

test("public search excludes drafts and unverified businesses", async () => {
  const pool = fakePool([]);
  await searchPublicListings(pool, {
    query: "Travel bag",
    countryCode: "ZA",
    category: "Bags",
    listingType: "product",
    limit: 20
  });
  const { sql, values } = pool.calls[0];
  assert.match(sql, /l\.status = 'published'/);
  assert.match(sql, /b\.status = 'active'/);
  assert.match(sql, /b\.verification_status = 'verified'/);
  assert.match(sql, /position\(\$1 in lower\(l\.title\)\)/);
  assert.deepEqual(values, [
    "travel bag", "travel bag", "travel bag", "travel bag",
    "ZA", "Bags", "product", 20
  ]);
});

test("public search validates filters and bounds result count", async () => {
  const pool = fakePool();
  await assert.rejects(searchPublicListings(pool, { limit: 500 }), /Invalid result limit/);
  await assert.rejects(searchPublicListings(pool, { listingType: "other" }), /Invalid listing type/);
  assert.equal(pool.calls.length, 0);
});

test("seller business list is restricted to the authenticated owner", async () => {
  const pool = fakePool([{ id: "12", name: "Durban Bags" }]);
  const rows = await listOwnerBusinesses(pool, "7");
  assert.equal(rows[0].name, "Durban Bags");
  assert.match(pool.calls[0].sql, /WHERE owner_user_id = \$1/);
  assert.match(pool.calls[0].sql, /LIMIT 100/);
  assert.deepEqual(pool.calls[0].values, ["7"]);
});

test("seller business list rejects malformed owner identifiers", async () => {
  const pool = fakePool();
  await assert.rejects(listOwnerBusinesses(pool, "0"), /Invalid owner/);
  assert.equal(pool.calls.length, 0);
});


test("seller listing list is restricted to businesses owned by the account", async () => {
  const pool = fakePool([{ id: "20", title: "Leather Bag", status: "draft" }]);
  const rows = await listOwnerListings(pool, "7");
  assert.equal(rows[0].title, "Leather Bag");
  assert.match(pool.calls[0].sql, /b\.owner_user_id = \$1/);
  assert.match(pool.calls[0].sql, /LIMIT 100/);
  assert.deepEqual(pool.calls[0].values, ["7"]);
});

test("seller listing list rejects malformed owner identifiers", async () => {
  const pool = fakePool();
  await assert.rejects(listOwnerListings(pool, "0"), /Invalid owner/);
  assert.equal(pool.calls.length, 0);
});
