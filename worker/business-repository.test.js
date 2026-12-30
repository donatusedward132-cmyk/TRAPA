import test from "node:test";
import assert from "node:assert/strict";
import {
  createBusinessDraft,
  updateBusinessDraft,
  submitBusinessForReview,
  listOwnerBusinesses
} from "./business-repository.js";

function fakePool(handler) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls) || { rows: [], rowCount: 0 };
    },
    release() { calls.push({ sql: "RELEASE", params: [] }); }
  };
  return {
    calls,
    async connect() { return client; },
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls) || { rows: [], rowCount: 0 };
    }
  };
}

const valid = {
  name: "Durban Bag Shop",
  slug: "durban-bag-shop",
  description: "Bags and travel goods",
  countryCode: "za",
  city: "Durban",
  websiteUrl: "https://example.com",
  contactEmail: "shop@example.com",
  phoneE164: "+27821234567"
};

test("creates a private draft owned by the authenticated account with parameterized values", async () => {
  const pool = fakePool(sql => sql.startsWith("INSERT INTO trapa_businesses")
    ? { rows: [{ id: "12", owner_user_id: "7", listing_status: "draft" }], rowCount: 1 }
    : { rows: [], rowCount: 1 });
  const result = await createBusinessDraft(pool, "7", valid);
  assert.equal(result.listing_status, "draft");
  const insert = pool.calls.find(call => call.sql.includes("INSERT INTO trapa_businesses"));
  assert.ok(insert.sql.includes("'draft'"));
  assert.deepEqual(insert.params.slice(0, 6), ["7", null, "Durban Bag Shop", "durban-bag-shop", "Bags and travel goods", "ZA"]);
  assert.ok(!insert.sql.includes("Durban Bag Shop"));
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
});

test("rejects invalid listing fields before database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => createBusinessDraft(pool, "7", { ...valid, countryCode: "ZAF" }), /two-letter/);
  await assert.rejects(() => createBusinessDraft(pool, "7", { ...valid, websiteUrl: "javascript:alert(1)" }), /website/);
  await assert.rejects(() => createBusinessDraft(pool, "7", { ...valid, slug: "Bad Slug" }), /lowercase/);
  await assert.rejects(() => createBusinessDraft(pool, "0", valid), /owner/);
  assert.equal(pool.calls.length, 0);
});

test("updates only a draft or rejected listing belonging to the same owner", async () => {
  const pool = fakePool(sql => sql.startsWith("UPDATE trapa_businesses")
    ? { rows: [{ id: "12", owner_user_id: "7", listing_status: "draft" }], rowCount: 1 }
    : { rows: [], rowCount: 1 });
  const result = await updateBusinessDraft(pool, "7", "12", { ...valid, city: "Pietermaritzburg" });
  assert.equal(result.id, "12");
  const update = pool.calls.find(call => call.sql.startsWith("UPDATE trapa_businesses"));
  assert.match(update.sql, /WHERE id=\$1 AND owner_user_id=\$2 AND listing_status IN \('draft','rejected'\)/);
  assert.deepEqual(update.params.slice(0, 2), ["12", "7"]);
});

test("submits an owned draft and records a moderation event transactionally", async () => {
  const pool = fakePool(sql => {
    if (sql.startsWith("SELECT id, listing_status")) return { rows: [{ id: "12", listing_status: "draft" }], rowCount: 1 };
    if (sql.startsWith("UPDATE trapa_businesses")) return { rows: [{ id: "12", listing_status: "pending_review" }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  });
  const result = await submitBusinessForReview(pool, "7", "12");
  assert.equal(result.listing_status, "pending_review");
  const event = pool.calls.find(call => call.sql.includes("INSERT INTO trapa_business_moderation_events"));
  assert.deepEqual(event.params, ["12", "draft"]);
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
});

test("does not resubmit a pending listing and rolls back", async () => {
  const pool = fakePool(sql => sql.startsWith("SELECT id, listing_status")
    ? { rows: [{ id: "12", listing_status: "pending_review" }], rowCount: 1 }
    : { rows: [], rowCount: 1 });
  await assert.rejects(() => submitBusinessForReview(pool, "7", "12"), /Only draft or rejected/);
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
  assert.ok(!pool.calls.some(call => call.sql.includes("UPDATE trapa_businesses")));
});

test("lists only businesses owned by the requesting account", async () => {
  const pool = fakePool(sql => sql.startsWith("SELECT")
    ? { rows: [{ id: "12", owner_user_id: "7" }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  const rows = await listOwnerBusinesses(pool, "7");
  assert.equal(rows[0].owner_user_id, "7");
  const query = pool.calls[0];
  assert.match(query.sql, /WHERE owner_user_id=\$1/);
  assert.deepEqual(query.params, ["7"]);
});
