# PostgreSQL shared rate limiter

## What this adds

The existing Railway adapter uses an in-process Map. That safeguard is local to one process, resets on restart, and does not coordinate multiple replicas.

`worker/postgres-rate-limiter.js` adds a PostgreSQL-backed fixed-window limiter. Each request performs one atomic `INSERT ... ON CONFLICT DO UPDATE` operation, so concurrent application replicas share a counter. The caller's raw key (which may include an IP address or normalized email) is hashed with SHA-256 before it is stored.

The helper fails closed: database errors or malformed database results throw, allowing the route to return its safe unavailable response rather than silently bypassing throttling.

## Deliberate release boundary

This is a standalone implementation and migration only. It is not wired into `worker/railway-server.js`, and it does not change production behavior.

Before wiring it in:
1. Review migration `002_shared_rate_limit_buckets.sql`.
2. Back up staging and verify the restore procedure.
3. Apply the migration to staging only.
4. Test limits across at least two application instances, including simultaneous requests and window expiry.
5. Add a controlled cleanup schedule for expired rows using `pruneExpiredRateLimitBuckets`.
6. Confirm the production database migration and rollback plan, then obtain explicit approval before production changes.

The migration is not run automatically at startup. The helper must not be enabled until the table exists in the target database.

## Operational notes

- Defaults: five requests per key per 60-second fixed window.
- Window and maximum are configurable with bounded integer values.
- Only a 64-character SHA-256 digest is persisted, not the original caller key.
- Expired rows require scheduled cleanup; cleanup is deliberately not performed on every user request.
- A shared database counter does not replace endpoint-specific controls, abuse monitoring, email-provider limits, or edge/network protections.
