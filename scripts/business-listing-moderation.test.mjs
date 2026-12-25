import test from "node:test";
import assert from "node:assert/strict";
import { listPendingBusinessListings, moderateBusinessListing } from "../worker/business-listing-moderation.js";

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

test("moderation queue contains only pending review listings", async () => {
  const pool = fakePool(() => ({ rows: [{ id: 7, listing_status: "pending_review" }] }));
  const rows = await listPendingBusinessListings(pool, 25);
  assert.equal(rows.length, 1);
  assert.match(pool.calls[0].sql, /WHERE listing_status = 'pending_review'/);
  assert.deepEqual(pool.calls[0].params, [25]);
});

test("moderation queue rejects unsafe limits", async () => {
  const pool = fakePool(() => ({ rows: [] }));
  await assert.rejects(() => listPendingBusinessListings(pool, 1000), /queue limit/);
  assert.equal(pool.calls.length, 0);
});

test("approval publishes a pending listing and writes an atomic audit entry", async () => {
  const pool = fakePool((sql, params) => ({ rows: [{ listing_id: "7", action: "approved", previous_status: "pending_review", new_status: "published" }] }));
  const result = await moderateBusinessListing(pool, "7", "approve", { actor: "founder-login" });
  assert.equal(result.new_status, "published");
  assert.match(pool.calls[0].sql, /WITH target AS MATERIALIZED/);
  assert.match(pool.calls[0].sql, /INSERT INTO trapa_business_listing_audit/);
  assert.deepEqual(pool.calls[0].params, ["7", "pending_review", "published", null, "approved", "founder-login"]);
});

test("rejection and suspension require a moderation note", async () => {
  const pool = fakePool(() => ({ rows: [] }));
  await assert.rejects(() => moderateBusinessListing(pool, "7", "reject"), /note is required/);
  await assert.rejects(() => moderateBusinessListing(pool, "7", "suspend"), /note is required/);
  assert.equal(pool.calls.length, 0);
});

test("rejection is restricted to pending review and stores the reason", async () => {
  const pool = fakePool((sql, params) => ({ rows: [{ listing_id: "7", action: "rejected", new_status: "rejected" }] }));
  const result = await moderateBusinessListing(pool, "7", "reject", { note: "Website could not be verified" });
  assert.equal(result.new_status, "rejected");
  assert.deepEqual(pool.calls[0].params, ["7", "pending_review", "rejected", "Website could not be verified", "rejected", null]);
});

test("unsupported transitions are rejected before database access", async () => {
  const pool = fakePool(() => ({ rows: [] }));
  await assert.rejects(() => moderateBusinessListing(pool, "7", "publish"), /Invalid moderation action/);
  assert.equal(pool.calls.length, 0);
});
