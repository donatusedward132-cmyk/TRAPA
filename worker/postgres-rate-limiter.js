const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_HITS = 5;

async function digestKey(key, secret) {
  const crypto = globalThis.crypto;
  if (!crypto?.subtle?.importKey || !crypto?.subtle?.sign) {
    throw new Error("Secure rate-limit key hashing is unavailable");
  }
  const signingKey = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", signingKey, new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * PostgreSQL-backed fixed-window limiter.
 *
 * Each call uses one atomic INSERT ... ON CONFLICT statement, so concurrent
 * Railway replicas share the same counter. A keyed HMAC-SHA-256 digest of the
 * caller-supplied key is stored; raw IP/email identifiers are not persisted.
 * The secret must remain private and stable across all replicas.
 *
 * The required migration is 002_shared_rate_limit_buckets.sql. Do not wire
 * this into production until that migration has been reviewed and applied.
 */
export function createPostgresRateLimiter(pool, options = {}) {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxHits = options.maxHits ?? DEFAULT_MAX_HITS;
  const keySecret = options.keySecret;

  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A PostgreSQL query pool is required");
  }
  if (typeof keySecret !== "string" || new TextEncoder().encode(keySecret).byteLength < 32) {
    throw new TypeError("A rate-limit key secret of at least 32 bytes is required");
  }
  if (!Number.isSafeInteger(windowMs) || windowMs < 1 || windowMs > 86_400_000) {
    throw new TypeError("Invalid rate-limit window");
  }
  if (!Number.isSafeInteger(maxHits) || maxHits < 1 || maxHits > 1_000_000) {
    throw new TypeError("Invalid rate-limit maximum");
  }

  return Object.freeze({
    async limit({ key } = {}) {
      if (typeof key !== "string" || key.length < 1 || key.length > 512) {
        throw new TypeError("Invalid rate-limit key");
      }

      const bucketKey = await digestKey(key, keySecret);
      const result = await pool.query(
        `INSERT INTO trapa_rate_limit_buckets
           (bucket_key, window_started_at, hit_count, expires_at)
         VALUES ($1, statement_timestamp(), 1,
           statement_timestamp() + ($2::bigint * INTERVAL '1 millisecond'))
         ON CONFLICT (bucket_key) DO UPDATE SET
           hit_count = CASE
             WHEN trapa_rate_limit_buckets.window_started_at
               <= statement_timestamp() - ($2::bigint * INTERVAL '1 millisecond')
             THEN 1
             ELSE trapa_rate_limit_buckets.hit_count + 1
           END,
           window_started_at = CASE
             WHEN trapa_rate_limit_buckets.window_started_at
               <= statement_timestamp() - ($2::bigint * INTERVAL '1 millisecond')
             THEN statement_timestamp()
             ELSE trapa_rate_limit_buckets.window_started_at
           END,
           expires_at = statement_timestamp() + ($2::bigint * INTERVAL '1 millisecond')
         RETURNING hit_count <= $3::integer AS success, hit_count`,
        [bucketKey, windowMs, maxHits]
      );

      if (!result || !Array.isArray(result.rows) || result.rows.length !== 1 ||
          typeof result.rows[0].success !== "boolean") {
        throw new Error("Rate-limit storage returned an invalid result");
      }
      return { success: result.rows[0].success };
    }
  });
}

/**
 * Bounded maintenance helper. Call from a controlled scheduled task; it is
 * intentionally not run automatically on user requests.
 */
export async function pruneExpiredRateLimitBuckets(pool, batchSize = 1000) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A PostgreSQL query pool is required");
  }
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 10_000) {
    throw new TypeError("Invalid cleanup batch size");
  }
  const result = await pool.query(
    `DELETE FROM trapa_rate_limit_buckets
     WHERE bucket_key IN (
       SELECT bucket_key
       FROM trapa_rate_limit_buckets
       WHERE expires_at <= statement_timestamp()
       ORDER BY expires_at
       LIMIT $1
     )`,
    [batchSize]
  );
  return Number(result.rowCount || 0);
}
