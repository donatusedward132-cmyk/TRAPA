const MAX_RATE_LIMIT = 10_000;
const MAX_WINDOW_SECONDS = 7 * 24 * 60 * 60;
const MAX_PRUNE_BATCH = 5_000;

function validHash(value) {
  if (!(value instanceof Uint8Array) || value.byteLength !== 32) {
    throw new TypeError("Rate-limit key hash must be 32 bytes");
  }
  return Buffer.from(value);
}

function validPositiveInteger(value, maximum, label) {
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`Invalid ${label}`);
  }
  return value;
}

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("Database rate limiter is unavailable");
  }
}

// Atomic shared fixed-window counter. Callers should pass an HMAC-SHA-256
// digest of a purpose-separated canonical key (for example, IP or normalized
// email); raw IP addresses and email addresses must never be stored here.
export async function consumeRateLimit(pool, keyHash, limitInput, windowSecondsInput) {
  requirePool(pool);
  const hash = validHash(keyHash);
  const limit = validPositiveInteger(limitInput, MAX_RATE_LIMIT, "rate-limit maximum");
  const windowSeconds = validPositiveInteger(windowSecondsInput, MAX_WINDOW_SECONDS, "rate-limit window");
  const result = await pool.query(
    `INSERT INTO trapa_rate_limits (key_hash, window_started_at, window_expires_at, request_count)
     VALUES ($1, NOW(), NOW() + ($2 * INTERVAL '1 second'), 1)
     ON CONFLICT (key_hash) DO UPDATE SET
       window_started_at = CASE
         WHEN trapa_rate_limits.window_expires_at <= NOW() THEN NOW()
         ELSE trapa_rate_limits.window_started_at
       END,
       window_expires_at = CASE
         WHEN trapa_rate_limits.window_expires_at <= NOW()
           THEN NOW() + ($2 * INTERVAL '1 second')
         ELSE trapa_rate_limits.window_expires_at
       END,
       request_count = CASE
         WHEN trapa_rate_limits.window_expires_at <= NOW() THEN 1
         ELSE trapa_rate_limits.request_count + 1
       END
     WHERE trapa_rate_limits.window_expires_at <= NOW()
        OR trapa_rate_limits.request_count < $3
     RETURNING request_count, window_expires_at,
       GREATEST(0, CEIL(EXTRACT(EPOCH FROM (window_expires_at - NOW()))))::int AS retry_after_seconds`,
    [hash, windowSeconds, limit]
  );
  const row = result.rows[0];
  if (!row) {
    // Read the active window in a fresh statement snapshot. The failed upsert
    // deliberately does not update a saturated counter; report its actual
    // remaining duration rather than the full configured window.
    const denied = await pool.query(
      `SELECT GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_expires_at - NOW()))))::int AS retry_after_seconds
       FROM trapa_rate_limits
       WHERE key_hash = $1 AND window_expires_at > NOW() AND request_count >= $2`,
      [hash, limit]
    );
    return {
      allowed: false,
      retry_after_seconds: Number(denied.rows[0]?.retry_after_seconds ?? 1)
    };
  }
  return {
    allowed: true,
    request_count: Number(row.request_count),
    retry_after_seconds: Number(row.retry_after_seconds)
  };
}

// Bounded maintenance helper. Run from a scheduled maintenance task; do not
// run an unbounded delete on an authentication request path.
export async function pruneExpiredRateLimits(pool, batchInput = 500) {
  requirePool(pool);
  const batch = validPositiveInteger(batchInput, MAX_PRUNE_BATCH, "rate-limit prune batch");
  const result = await pool.query(
    `DELETE FROM trapa_rate_limits
     WHERE ctid IN (
       SELECT ctid FROM trapa_rate_limits
       WHERE window_expires_at <= NOW()
       ORDER BY window_expires_at
       LIMIT $1
     )`,
    [batch]
  );
  return result.rowCount ?? 0;
}
