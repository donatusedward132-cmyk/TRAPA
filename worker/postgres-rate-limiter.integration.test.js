import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { createPostgresRateLimiter } from "./postgres-rate-limiter.js";

const databaseUrl = process.env.TRAPA_TEST_DATABASE_URL;
const SECRET = "trapa-ci-integration-secret-at-least-32-bytes";

test("independent PostgreSQL pools enforce one shared concurrent fixed-window limit", {
  skip: !databaseUrl && "TRAPA_TEST_DATABASE_URL is not configured"
}, async () => {
  const firstPool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  const secondPool = new pg.Pool({ connectionString: databaseUrl, max: 10 });

  try {
    // This test runs only against the disposable PostgreSQL service in CI.
    await firstPool.query(`
      CREATE TABLE IF NOT EXISTS trapa_rate_limit_buckets (
        bucket_key TEXT PRIMARY KEY,
        window_started_at TIMESTAMPTZ NOT NULL,
        hit_count INTEGER NOT NULL CHECK (hit_count >= 1),
        expires_at TIMESTAMPTZ NOT NULL,
        CONSTRAINT trapa_rate_limit_bucket_key_hash CHECK (bucket_key ~ '^[a-f0-9]{64}$'),
        CONSTRAINT trapa_rate_limit_bucket_expiry CHECK (expires_at > window_started_at)
      )
    `);
    await firstPool.query("TRUNCATE TABLE trapa_rate_limit_buckets");

    const firstReplica = createPostgresRateLimiter(firstPool, {
      windowMs: 60_000, maxHits: 5, keySecret: SECRET
    });
    const secondReplica = createPostgresRateLimiter(secondPool, {
      windowMs: 60_000, maxHits: 5, keySecret: SECRET
    });

    const attempts = await Promise.all(Array.from({ length: 40 }, (_, index) =>
      (index % 2 ? firstReplica : secondReplica).limit({ key: "integration:shared-client" })
    ));
    assert.equal(attempts.filter(result => result.success).length, 5);
    assert.equal(attempts.filter(result => !result.success).length, 35);

    const stored = await firstPool.query(
      "SELECT bucket_key, hit_count FROM trapa_rate_limit_buckets"
    );
    assert.equal(stored.rows.length, 1);
    assert.equal(stored.rows[0].hit_count, 40);
    assert.match(stored.rows[0].bucket_key, /^[a-f0-9]{64}$/);
    assert.notEqual(stored.rows[0].bucket_key, "integration:shared-client");

    await firstPool.query("TRUNCATE TABLE trapa_rate_limit_buckets");
    const shortWindowFirst = createPostgresRateLimiter(firstPool, {
      windowMs: 100, maxHits: 1, keySecret: SECRET
    });
    const shortWindowSecond = createPostgresRateLimiter(secondPool, {
      windowMs: 100, maxHits: 1, keySecret: SECRET
    });
    assert.deepEqual(
      await shortWindowFirst.limit({ key: "integration:window-reset" }),
      { success: true }
    );
    assert.deepEqual(
      await shortWindowSecond.limit({ key: "integration:window-reset" }),
      { success: false }
    );
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.deepEqual(
      await shortWindowSecond.limit({ key: "integration:window-reset" }),
      { success: true }
    );
  } finally {
    await Promise.all([firstPool.end(), secondPool.end()]);
  }
});
