import test from "node:test";
import assert from "node:assert/strict";
import {
  createConfiguredRateLimiter,
  parseSharedRateLimitingFlag
} from "./rate-limiter-adapter.js";

const SECRET = "trapa-test-rate-limit-secret-at-least-32-bytes";

test("parses only explicit shared rate-limit environment values", () => {
  assert.equal(parseSharedRateLimitingFlag(undefined), false);
  assert.equal(parseSharedRateLimitingFlag("false"), false);
  assert.equal(parseSharedRateLimitingFlag("true"), true);
  for (const value of ["TRUE", "yes", "1", "", " true "]) {
    assert.throws(() => parseSharedRateLimitingFlag(value), /must be exactly true or false/);
  }
});

test("keeps the existing bounded in-process limiter when shared mode is off", async () => {
  const limiter = createConfiguredRateLimiter();
  for (let i = 0; i < 5; i++) {
    assert.deepEqual(await limiter.limit({ key: "client-a" }), { success: true });
  }
  assert.deepEqual(await limiter.limit({ key: "client-a" }), { success: false });
});

test("uses PostgreSQL when shared mode is explicitly enabled", async () => {
  let queryCount = 0;
  const pool = {
    async query(_sql, params) {
      queryCount += 1;
      assert.match(params[0], /^[a-f0-9]{64}$/);
      return { rows: [{ success: queryCount <= 5, hit_count: queryCount }] };
    }
  };
  const limiter = createConfiguredRateLimiter({
    pool,
    keySecret: SECRET,
    sharedEnabled: true
  });
  assert.deepEqual(await limiter.limit({ key: "client-a" }), { success: true });
  assert.equal(queryCount, 1);
});

test("does not silently fall back when shared mode lacks required configuration", () => {
  assert.throws(
    () => createConfiguredRateLimiter({ sharedEnabled: true, keySecret: SECRET }),
    /requires a PostgreSQL pool/
  );
  assert.throws(
    () => createConfiguredRateLimiter({ sharedEnabled: true, pool: { query() {} }, keySecret: "short" }),
    /secret of at least 32 bytes/
  );
});

test("rejects malformed caller keys in local mode", async () => {
  const limiter = createConfiguredRateLimiter();
  await assert.rejects(() => limiter.limit({ key: "" }), /Invalid rate-limit key/);
});
