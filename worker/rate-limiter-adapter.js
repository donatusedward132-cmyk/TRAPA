import { createPostgresRateLimiter } from "./postgres-rate-limiter.js";

const RATE_WINDOW_MS = 60_000;
const MAX_RATE_KEYS = 10_000;

export function parseSharedRateLimitingFlag(value) {
  if (value === undefined || value === "false") return false;
  if (value === "true") return true;
  throw new TypeError("TRAPA_SHARED_RATE_LIMITING_ENABLED must be exactly true or false");
}

function createLocalRateLimiter() {
  const hits = new Map();

  return Object.freeze({
    async limit({ key } = {}) {
      if (typeof key !== "string" || key.length < 1 || key.length > 512) {
        throw new TypeError("Invalid rate-limit key");
      }

      const now = Date.now();
      let record = hits.get(key);
      if (!record || now - record.startedAt >= RATE_WINDOW_MS) {
        hits.set(key, { startedAt: now, count: 1 });
        record = hits.get(key);
      } else {
        record.count += 1;
      }

      if (hits.size > MAX_RATE_KEYS) {
        for (const [storedKey, storedRecord] of hits) {
          if (now - storedRecord.startedAt >= RATE_WINDOW_MS) hits.delete(storedKey);
          if (hits.size <= MAX_RATE_KEYS) break;
        }
        while (hits.size > MAX_RATE_KEYS) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey === undefined) break;
          hits.delete(oldestKey);
        }
      }

      return { success: record.count <= 5 };
    }
  });
}

/**
 * Shared limiting is opt-in and cannot silently fall back to process memory.
 * Keep it disabled until the PostgreSQL migration and secret are provisioned.
 */
export function createConfiguredRateLimiter({
  pool,
  keySecret,
  sharedEnabled = false
} = {}) {
  if (sharedEnabled) {
    if (!pool || typeof pool.query !== "function") {
      throw new TypeError("Shared rate limiting requires a PostgreSQL pool");
    }
    return createPostgresRateLimiter(pool, { keySecret });
  }
  return createLocalRateLimiter();
}
