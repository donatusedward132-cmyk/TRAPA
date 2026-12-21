import test from "node:test";
import assert from "node:assert/strict";
import { createStore, listStoresForOwner, createStoreProduct, listStoreProductsForOwner, getPublishedStoreBySlug } from "./store-repository.js";

function fakePool(responses = []) {
  const calls = [];
  return {
    calls,
    async query(sql, params) { calls.push({ sql, params }); return responses.shift() || { rows: [] }; },
    async connect() { throw new Error("not used"); }
  };
}

test("store creation derives ownership from the authenticated caller and uses parameters", async () => {
  const pool = fakePool([{ rows: [{ id: "5", slug: "sample-shop", display_name: "Sample Shop" }] }]);
  const result = await createStore(pool, "42", { displayName: "Sample Shop", slug: "Sample Shop" });
  assert.equal(result.id, "5");
  assert.deepEqual(pool.calls[0].params, ["42", "sample-shop", "Sample Shop", "", "enquiry"]);
  assert.match(pool.calls[0].sql, /owner_user_id/);
  assert.match(pool.calls[0].sql, /\$1/);
});

test("owner store listing is scoped to the authenticated user", async () => {
  const pool = fakePool([{ rows: [] }]);
  await listStoresForOwner(pool, "42");
  assert.match(pool.calls[0].sql, /WHERE owner_user_id = \$1/);
  assert.deepEqual(pool.calls[0].params, ["42"]);
});

test("product creation checks ownership in the INSERT query", async () => {
  const pool = fakePool([{ rows: [{ id: "9", store_id: "5", name: "Mug" }] }]);
  const product = await createStoreProduct(pool, "42", "5", { name: "Mug", priceMinor: 9500 });
  assert.equal(product.id, "9");
  assert.match(pool.calls[0].sql, /s\.owner_user_id = \$2/);
  assert.deepEqual(pool.calls[0].params, ["5", "42", null, "Mug", "", 9500, "ZAR"]);
});

test("product listing is tenant-scoped through the parent store", async () => {
  const pool = fakePool([{ rows: [] }]);
  await listStoreProductsForOwner(pool, "42", "5");
  assert.match(pool.calls[0].sql, /s\.owner_user_id = \$2/);
  assert.deepEqual(pool.calls[0].params, ["5", "42"]);
});

test("public catalogue returns only published stores and active products", async () => {
  const pool = fakePool([{ rows: [{ id: "5", slug: "sample-shop" }] }, { rows: [{ id: "9", name: "Mug" }] }]);
  const result = await getPublishedStoreBySlug(pool, "Sample Shop");
  assert.equal(result.products.length, 1);
  assert.match(pool.calls[0].sql, /status = 'published'/);
  assert.match(pool.calls[1].sql, /status = 'active'/);
});

test("invalid money, text and owner values are rejected before SQL", async () => {
  const pool = fakePool();
  await assert.rejects(() => createStore(pool, "0 OR 1=1", { displayName: "Shop" }), /owner/i);
  await assert.rejects(() => createStoreProduct(pool, "42", "5", { name: "Mug", priceMinor: 1.25 }), /price/i);
  await assert.rejects(() => createStore(pool, "42", { displayName: " " }), /store name/i);
  assert.equal(pool.calls.length, 0);
});
