import test from "node:test";
import assert from "node:assert/strict";
import {
  createPostgresRateLimiter,
  pruneExpiredRateLimitBuckets
} from "./postgres-rate-limiter.js";

test("uses an atomic shared PostgreSQL upsert and stores only a hashed key", async () => {
  let call;
  const pool = {
    async query(sql, params) {
      call = { sql, params };
      return { rows: [{ success: true, hit_count: 1 }], rowCount: 1 };
    }
  };
  const limiter = createPostgresRateLimiter(pool, { windowMs: 60_000, maxHits: 5, keySecret: "trapa-test-rate-limit-secret-at-least-32-bytes" });
  const result = await limiter.limit({ key: "login:203.0.113.10" });

  assert.deepEqual(result, { success: true });
  assert.match(call.sql, /INSERT INTO trapa_rate_limit_buckets/);
  assert.match(call.sql, /ON CONFLICT \(bucket_key\) DO UPDATE/);
  assert.match(call.sql, /RETURNING hit_count <= \$3::integer AS success/);
  assert.equal(call.params[0].length, 64);
  assert.match(call.params[0], /^[a-f0-9]{64}$/);
  assert.notEqual(call.params[0], "login:203.0.113.10");
  assert.deepEqual(call.params.slice(1), [60_000, 5]);
});

test("the same caller key produces different digests under different secrets", async () => {
  const digests = [];
  const pool = { query: async (_sql, params) => {
    digests.push(params[0]);
    return { rows: [{ success: true }], rowCount: 1 };
  }};
  const key = "signup:user@example.com";
  await createPostgresRateLimiter(pool, { keySecret: "trapa-test-rate-limit-secret-at-least-32-bytes" }).limit({ key });
  await createPostgresRateLimiter(pool, { keySecret: "trapa-test-rate-limit-secret-rotated" }).limit({ key });
  assert.notEqual(digests[0], digests[1]);
});

test("returns a blocked result when the shared counter exceeds the maximum", async () => {
  const limiter = createPostgresRateLimiter({
    query: async () => ({ rows: [{ success: false, hit_count: 6 }], rowCount: 1 })
  }, { keySecret: "trapa-test-rate-limit-secret-at-least-32-bytes" });
  assert.deepEqual(await limiter.limit({ key: "signup:person@example.com" }), { success: false });
});

test("fails closed when PostgreSQL is unavailable or returns an invalid result", async () => {
  const unavailable = createPostgresRateLimiter({
    query: async () => { throw new Error("database unavailable"); }
  }, { keySecret: "trapa-test-rate-limit-secret-at-least-32-bytes" });
  await assert.rejects(() => unavailable.limit({ key: "api:client" }), /database unavailable/);

  const malformed = createPostgresRateLimiter({
    query: async () => ({ rows: [], rowCount: 0 })
  }, { keySecret: "trapa-test-rate-limit-secret-at-least-32-bytes" });
  await assert.rejects(() => malformed.limit({ key: "api:client" }), /invalid result/);
});

test("rejects invalid limiter settings and caller keys before database access", async () => {
  let calls = 0;
  const pool = { query: async () => { calls += 1; return { rows: [{ success: true }] }; } };
  assert.throws(() => createPostgresRateLimiter(pool), /secret of at least 32 bytes/);
  assert.throws(() => createPostgresRateLimiter(pool, { keySecret: "short" }), /secret of at least 32 bytes/);
  const keySecret = "trapa-test-rate-limit-secret-at-least-32-bytes";
  assert.throws(() => createPostgresRateLimiter(pool, { keySecret, windowMs: 0 }), /Invalid rate-limit window/);
  assert.throws(() => createPostgresRateLimiter(pool, { keySecret, maxHits: 0 }), /Invalid rate-limit maximum/);
  const limiter = createPostgresRateLimiter(pool, { keySecret });
  await assert.rejects(() => limiter.limit({ key: "" }), /Invalid rate-limit key/);
  await assert.rejects(() => limiter.limit({ key: "x".repeat(513) }), /Invalid rate-limit key/);
  assert.equal(calls, 0);
});

test("prunes expired buckets in bounded batches", async () => {
  let call;
  const pool = {
    async query(sql, params) {
      call = { sql, params };
      return { rowCount: 17 };
    }
  };
  assert.equal(await pruneExpiredRateLimitBuckets(pool, 250), 17);
  assert.match(call.sql, /expires_at <= statement_timestamp\(\)/);
  assert.deepEqual(call.params, [250]);
  await assert.rejects(() => pruneExpiredRateLimitBuckets(pool, 0), /Invalid cleanup batch size/);
});
