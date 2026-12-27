import test from "node:test";
import assert from "node:assert/strict";
import { handleBusinessListingRequest } from "./business-listing-api.js";

function request(path, method = "GET", body, cookie = "__Host-trapa_session=" + "A".repeat(43)) {
  return new Request("https://trapa.example" + path, {
    method,
    headers: {
      Cookie: cookie,
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

function poolWith(handler) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params);
    }
  };
}

test("public search exposes only published businesses and requires no seller session", async () => {
  const pool = poolWith((sql, params) => ({ rows: [{ id: 4, business_name: "Cape Bags" }], rowCount: 1 }));
  const result = await handleBusinessListingRequest(
    request("/api/businesses/search?q=bag&country=ZA&category=fashion", "GET", undefined, ""),
    { TRAPA_DB_POOL: pool }
  );
  assert.equal(result.status, 200);
  assert.match((await result.text()), /Cape Bags/);
  assert.match(pool.calls[0].sql, /l.status = 'published'/);
  assert.match(pool.calls[0].sql, /jsonb_agg\(jsonb_build_object\('term', st.term, 'type', st.term_type\)/);
  assert.match(pool.calls[0].sql, /AS search_terms/);
  assert.deepEqual(pool.calls[0].params.slice(0, 3), ["bag", "ZA", "fashion"]);
});

test("public category list requires no seller session and returns active categories", async () => {
  const pool = poolWith(() => ({ rows: [{ id: 2, name: "Fashion", slug: "fashion" }], rowCount: 1 }));
  const result = await handleBusinessListingRequest(
    request("/api/businesses/categories", "GET", undefined, ""),
    { TRAPA_DB_POOL: pool }
  );
  assert.equal(result.status, 200);
  assert.match(await result.text(), /Fashion/);
  assert.match(pool.calls[0].sql, /WHERE is_active = TRUE/);
  assert.deepEqual(pool.calls[0].params, [200]);
});

test("seller endpoints reject missing sessions", async () => {
  const pool = poolWith(() => ({ rows: [], rowCount: 0 }));
  const result = await handleBusinessListingRequest(
    request("/api/seller/businesses", "GET", undefined, ""),
    { TRAPA_DB_POOL: pool }
  );
  assert.equal(result.status, 401);
  assert.equal(pool.calls.length, 0);
});

test("seller draft creation uses the authenticated account ID, not a client-supplied owner", async () => {
  const pool = poolWith((sql, params) => ({ rows: [{ id: 8, business_name: "Cape Bags", status: "draft" }], rowCount: 1 }));
  const result = await handleBusinessListingRequest(
    request("/api/seller/businesses", "POST", {
      businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
      categoryName: "Fashion", categorySlug: "fashion", ownerUserId: "attacker-controlled"
    }),
    { TRAPA_DB_POOL: pool },
    { findSession: async () => ({ userId: "42" }) }
  );
  assert.equal(result.status, 201);
  assert.equal(pool.calls[0].params[0], "42");
  assert.equal(pool.calls[0].params[1], "Cape Bags");
  assert.equal(pool.calls[0].sql.includes("ownerUserId"), false);
});

test("seller draft submission is scoped to the authenticated seller", async () => {
  const pool = poolWith((sql, params) => ({ rows: [], rowCount: 0 }));
  const result = await handleBusinessListingRequest(
    request("/api/seller/businesses/8/submit", "POST"),
    { TRAPA_DB_POOL: pool },
    { findSession: async () => ({ userId: "42" }) }
  );
  assert.equal(result.status, 404);
  assert.match(pool.calls[0].sql, /id = \$1 AND owner_user_id = \$2 AND status = 'draft'/);
  assert.deepEqual(pool.calls[0].params, ["8", "42"]);
});

test("unmatched paths are left for the main worker router", async () => {
  const result = await handleBusinessListingRequest(request("/health"), {});
  assert.equal(result, null);
});

test("seller draft edit uses the authenticated account and returns 404 for another seller's listing", async () => {
  const pool = poolWith((sql, params) => ({ rows: [], rowCount: 0 }));
  const result = await handleBusinessListingRequest(
    request("/api/seller/businesses/8", "PUT", {
      businessName: "Cape Bags", slug: "cape-bags", countryCode: "ZA",
      categoryName: "Fashion", categorySlug: "fashion", description: "A business description long enough for validation."
    }),
    { TRAPA_DB_POOL: pool },
    { findSession: async () => ({ userId: "42" }) }
  );
  assert.equal(result.status, 404);
  assert.ok(pool.calls[0].sql.includes("WHERE id = $1 AND owner_user_id = $2 AND status = 'draft'"));
  assert.deepEqual(pool.calls[0].params.slice(0, 2), ["8", "42"]);
});

test("seller draft edit rejects requests without JSON content type", async () => {
  const req = new Request("https://trapa.example/api/seller/businesses/8", {
    method: "PUT", headers: { Cookie: "__Host-trapa_session=" + "A".repeat(43) }, body: "{}"
  });
  const result = await handleBusinessListingRequest(req, { TRAPA_DB_POOL: poolWith(() => ({ rows: [], rowCount: 0 })) }, {
    findSession: async () => ({ userId: "42" })
  });
  assert.equal(result.status, 415);
});
