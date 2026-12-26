import test from "node:test";
import assert from "node:assert/strict";
import { handleBusinessListingRequest } from "../worker/business-listing-routes.js";

const origin = "https://donatusedward132-cmyk.github.io";
const allowedOrigins = new Set([origin]);

function poolReturning(rows = []) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      return { rows, rowCount: rows.length };
    }
  };
}
function request(path, method = "GET", body, withSession = true) {
  const headers = new Headers({ Origin: origin });
  if (withSession) headers.set("Cookie", "__Host-trapa_session=" + "a".repeat(43));
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request("https://api.trapa.example" + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
}
const options = { allowedOrigins, resolveSession: async () => ({ userId: "42" }) };

test("public marketplace endpoint searches published listings only", async () => {
  const pool = poolReturning([{ id: "1", business_name: "Bag Shop" }]);
  const response = await handleBusinessListingRequest(
    request("/api/marketplace/businesses?q=bag&country=ZA&category=3"), { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.equal((await response.json()).businesses.length, 1);
  assert.match(pool.calls[0].sql, /listing_status = 'published'/);
  assert.deepEqual(pool.calls[0].params, ["bag", "ZA", "3", 20]);
});

test("public category endpoint returns active categories without seller sign-in", async () => {
  const pool = poolReturning([{ id: "2", name: "Bags & Luggage", slug: "bags-luggage" }]);
  const response = await handleBusinessListingRequest(
    request("/api/marketplace/categories", "GET", undefined, false), { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).categories[0].slug, "bags-luggage");
  assert.match(pool.calls[0].sql, /trapa_business_categories/);
});

test("public marketplace rejects malformed category filters", async () => {
  const pool = poolReturning([]);
  const response = await handleBusinessListingRequest(
    request("/api/marketplace/businesses?category=all"), { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 400);
  assert.equal(pool.calls.length, 0);
});

test("seller listing routes require a valid session", async () => {
  const pool = poolReturning([]);
  const response = await handleBusinessListingRequest(
    request("/api/seller/listings", "GET", undefined, false), { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 401);
  assert.equal(pool.calls.length, 0);
});

test("seller reads are scoped to the signed-in account", async () => {
  const pool = poolReturning([{ id: "9", business_name: "My Shop" }]);
  const response = await handleBusinessListingRequest(
    request("/api/seller/listings"), { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 200);
  assert.deepEqual(pool.calls[0].params, ["42"]);
  assert.match(pool.calls[0].sql, /owner_user_id = \$1/);
});

test("seller create binds ownership to the authenticated account", async () => {
  const pool = poolReturning([{ id: "11", owner_user_id: "42", business_name: "My Shop" }]);
  const response = await handleBusinessListingRequest(
    request("/api/seller/listings", "POST", { businessName: "My Shop", countryCode: "ZA" }),
    { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.equal(pool.calls[0].params[0], "42");
});

test("seller update and submit use the authenticated owner id", async () => {
  const pool = poolReturning([{ id: "11", owner_user_id: "42" }]);
  const update = await handleBusinessListingRequest(
    request("/api/seller/listings/11", "PATCH", { businessName: "My Shop", countryCode: "ZA" }),
    { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(update.status, 200);
  assert.equal(pool.calls[0].params[0], "11");
  assert.equal(pool.calls[0].params[1], "42");
  const submit = await handleBusinessListingRequest(
    request("/api/seller/listings/11/submit", "POST", {}),
    { TRAPA_DB_POOL: pool }, options
  );
  assert.equal(submit.status, 200);
  assert.deepEqual(pool.calls[1].params, ["11", "42"]);
});

test("mutating seller requests reject missing or untrusted origins", async () => {
  const pool = poolReturning([]);
  const noOrigin = new Request("https://api.trapa.example/api/seller/listings", {
    method: "POST", headers: { Cookie: "__Host-trapa_session=" + "a".repeat(43), "Content-Type": "application/json" }, body: "{}"
  });
  const response = await handleBusinessListingRequest(noOrigin, { TRAPA_DB_POOL: pool }, options);
  assert.equal(response.status, 403);
  assert.equal(pool.calls.length, 0);
});

test("unknown paths are not handled by the marketplace router", async () => {
  const response = await handleBusinessListingRequest(
    request("/api/unknown"), { TRAPA_DB_POOL: poolReturning([]) }, options
  );
  assert.equal(response, null);
});
