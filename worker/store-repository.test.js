import test from "node:test";
import assert from "node:assert/strict";
import { createStore, listStoresForOwner, createStoreProduct, listStoreProductsForOwner, getPublishedStoreBySlug, listStoreEnquiriesForOwner } from "./store-repository.js";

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
  assert.match(pool.calls[0].sql, /SELECT s\.id, \$3, \$4, \$5, \$6/);
  assert.deepEqual(pool.calls[0].params, ["5", "42", "Mug", "", 9500, "ZAR"]);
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


function transactionPool(handler) {
  const calls = [];
  const client = {
    async query(sql, params = []) { calls.push({ sql, params }); return handler(sql, params); },
    release() { calls.push({ sql: "RELEASE", params: [] }); }
  };
  return {
    calls,
    async query() { throw new Error("pool.query should not be used inside enquiry transaction"); },
    async connect() { return client; }
  };
}

const deterministicCrypto = {
  getRandomValues(bytes) { bytes.fill(7); return bytes; }
};

test("enquiry stores customer contact and product price snapshots in one transaction", async () => {
  const pool = transactionPool((sql) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("SELECT id FROM trapa_stores")) return { rows: [{ id: "5" }] };
    if (sql.includes("INSERT INTO trapa_store_enquiries")) return { rows: [{ id: "11", public_reference: "public-ref", status: "new" }] };
    if (sql.includes("SELECT id, name, price_minor, currency")) return { rows: [{ id: "9", name: "Mug", price_minor: 9500, currency: "ZAR" }] };
    if (sql.includes("INSERT INTO trapa_store_enquiry_items")) return { rows: [] };
    throw new Error("Unexpected SQL: " + sql);
  });
  const { createStoreEnquiry } = await import("./store-repository.js");
  const result = await createStoreEnquiry(pool, "sample-shop", {
    customerName: "Alex", customerContact: "alex@example.com", message: "Please contact me",
    items: [{ productId: "9", quantity: 2 }]
  }, { cryptoProvider: deterministicCrypto });
  assert.equal(result.id, "11");
  assert.equal(result.itemCount, 1);
  assert.equal(pool.calls[0].sql, "BEGIN");
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
  const snapshot = pool.calls.find(call => call.sql.includes("INSERT INTO trapa_store_enquiry_items"));
  assert.deepEqual(snapshot.params.slice(1), ["9", "Mug", 9500, "ZAR", 2]);
});

test("enquiry rolls back if a product does not belong to the published store", async () => {
  const pool = transactionPool((sql) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("SELECT id FROM trapa_stores")) return { rows: [{ id: "5" }] };
    if (sql.includes("INSERT INTO trapa_store_enquiries")) return { rows: [{ id: "11", public_reference: "public-ref", status: "new" }] };
    if (sql.includes("SELECT id, name, price_minor, currency")) return { rows: [] };
    throw new Error("Unexpected SQL: " + sql);
  });
  const { createStoreEnquiry } = await import("./store-repository.js");
  await assert.rejects(() => createStoreEnquiry(pool, "sample-shop", {
    customerContact: "alex@example.com", message: "Question",
    items: [{ productId: "999", quantity: 1 }]
  }, { cryptoProvider: deterministicCrypto }), /Invalid enquiry product/);
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
  assert.equal(pool.calls.some(call => call.sql === "COMMIT"), false);
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
});

test("enquiry input validation rejects oversized or empty contact requests before opening a transaction", async () => {
  let connections = 0;
  const pool = { async query() {}, async connect() { connections++; throw new Error("must not connect"); } };
  const { createStoreEnquiry } = await import("./store-repository.js");
  await assert.rejects(() => createStoreEnquiry(pool, "sample-shop", {
    customerContact: "x".repeat(255), message: "Question", items: [{ productId: "9" }]
  }, { cryptoProvider: deterministicCrypto }), /customer contact/i);
  await assert.rejects(() => createStoreEnquiry(pool, "sample-shop", {
    customerContact: "alex@example.com", items: [{ productId: "9" }]
  }, { cryptoProvider: deterministicCrypto }), /enquiry details/i);
  assert.equal(connections, 0);
});


test("merchant enquiry inbox query is scoped to the owning store and includes item snapshots", async () => {
  const pool = fakePool([{ rows: [{ id: "11", public_reference: "opaque-reference", customer_contact: "customer@example.com", items: [] }] }]);
  const rows = await listStoreEnquiriesForOwner(pool, "42", "5");
  assert.equal(rows[0].id, "11");
  assert.match(pool.calls[0].sql, /s\.owner_user_id = \$2/);
  assert.match(pool.calls[0].sql, /trapa_store_enquiry_items/);
  assert.deepEqual(pool.calls[0].params, ["5", "42"]);
});
