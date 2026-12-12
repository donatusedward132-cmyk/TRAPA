import test from "node:test";
import assert from "node:assert/strict";
import { consumeRateLimit, pruneExpiredRateLimits } from "./account-rate-limit-store.js";

function makePool(handler) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls);
    }
  };
}

const hash = new Uint8Array(32).fill(11);

test("shared rate limit uses one atomic upsert and returns the database window", async () => {
  const pool = makePool((sql, params) => {
    assert.match(sql, /INSERT INTO trapa_rate_limits/);
    assert.match(sql, /ON CONFLICT \(key_hash\) DO UPDATE/);
    assert.match(sql, /request_count < \$3/);
    assert.match(sql, /window_expires_at <= NOW\(\)/);
    assert.deepEqual(params[0], Buffer.from(hash));
    assert.equal(params[1], 60);
    assert.equal(params[2], 5);
    return { rows: [{ request_count: 3, retry_after_seconds: 42 }] };
  });
  const result = await consumeRateLimit(pool, hash, 5, 60);
  assert.deepEqual(result, { allowed: true, request_count: 3, retry_after_seconds: 42 });
  assert.equal(pool.calls.length, 1);
});

test("a full active window is denied without incrementing the counter", async () => {
  const pool = makePool(sql => {
    assert.match(sql, /WHERE trapa_rate_limits.window_expires_at <= NOW\(\)/);
    return { rows: [] };
  });
  assert.deepEqual(await consumeRateLimit(pool, hash, 2, 30), {
    allowed: false, retry_after_seconds: 30
  });
});

test("invalid rate-limit inputs are rejected before database access", async () => {
  const pool = makePool(() => ({ rows: [] }));
  await assert.rejects(consumeRateLimit(pool, new Uint8Array(8), 5, 60), /32 bytes/);
  await assert.rejects(consumeRateLimit(pool, hash, 0, 60), /rate-limit maximum/);
  await assert.rejects(consumeRateLimit(pool, hash, 5, 0), /rate-limit window/);
  assert.equal(pool.calls.length, 0);
});

test("expired-key cleanup is bounded and uses a parameterized batch size", async () => {
  const pool = makePool((sql, params) => {
    assert.match(sql, /DELETE FROM trapa_rate_limits/);
    assert.match(sql, /window_expires_at <= NOW\(\)/);
    assert.match(sql, /LIMIT \$1/);
    assert.deepEqual(params, [250]);
    return { rowCount: 17 };
  });
  assert.equal(await pruneExpiredRateLimits(pool, 250), 17);
  await assert.rejects(pruneExpiredRateLimits(pool, 0), /prune batch/);
  assert.equal(pool.calls.length, 1);
});
