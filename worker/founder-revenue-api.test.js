import test from "node:test";
import assert from "node:assert/strict";
import { handleFounderRevenueRequest } from "./founder-revenue-api.js";

const request = () => new Request("https://api.example/api/founder/revenue");

test("founder revenue endpoint is not exposed without founder authorization", async () => {
  const response = await handleFounderRevenueRequest(request(), { TRAPA_DB_POOL: { query: async () => { throw new Error("must not query"); } } }, false);
  assert.equal(response.status, 401);
});

test("founder revenue endpoint returns only TRAPA platform ledger totals", async () => {
  let sql = "";
  const response = await handleFounderRevenueRequest(request(), {
    TRAPA_DB_POOL: { query: async statement => {
      sql = statement;
      return { rows: [{ total_gross_cents: "25000", today_gross_cents: "5000", month_gross_cents: "18000", verified_transactions: "3" }] };
    } }
  }, true);
  assert.equal(response.status, 200);
  assert.match(sql, /trapa_platform_revenue_ledger/);
  assert.match(sql, /currency = 'ZAR'/);
  assert.doesNotMatch(sql, /trapa_payment_orders|trapa_payment_events/);
  assert.deepEqual(await response.json(), {
    currency: "ZAR",
    totalReceivedCents: 25000,
    receivedTodayCents: 5000,
    receivedThisMonthCents: 18000,
    verifiedTransactions: 3,
    availableToWithdrawCents: null,
    payoutStatus: "not_connected",
    note: "Verified gross sales are not the same as settled funds available to withdraw."
  });
});

test("missing platform ledger stays unavailable instead of showing fake zero revenue", async () => {
  const response = await handleFounderRevenueRequest(request(), {
    TRAPA_DB_POOL: { query: async () => { throw new Error("relation missing"); } }
  }, true);
  assert.equal(response.status, 503);
});

test("unavailable database is not mistaken for zero", async () => {
  const response = await handleFounderRevenueRequest(request(), {}, true);
  assert.equal(response.status, 503);
});

test("unrelated route is ignored", async () => {
  const other = new Request("https://api.example/health");
  assert.equal(await handleFounderRevenueRequest(other, {}, false), null);
});
