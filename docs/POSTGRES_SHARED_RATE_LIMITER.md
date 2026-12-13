# PostgreSQL shared rate limiter

## What this adds

The previous Railway adapter used an in-process Map. That safeguard is local to one process, resets on restart, and does not coordinate multiple replicas. The current draft can select PostgreSQL shared counters behind an explicit fail-fast setting.

`worker/postgres-rate-limiter.js` adds a PostgreSQL-backed fixed-window limiter. Each request performs one atomic `INSERT ... ON CONFLICT DO UPDATE` operation, so concurrent application replicas share a counter. The caller's raw key (which may include an IP address or normalized email) is transformed with HMAC-SHA-256 using a private server-side secret before it is stored. A plain unkeyed hash is not sufficient protection for guessable identifiers such as email addresses. The secret must contain at least 32 bytes, remain identical across replicas, and never be exposed to browser code, logs, or source control. Rotating it changes bucket identifiers and resets existing rate-limit buckets, so rotation needs a coordinated plan.

The helper fails closed: database errors or malformed database results throw, allowing the route to return its safe unavailable response rather than silently bypassing throttling.

## Deliberate release boundary

This draft wires the limiter adapter into `worker/railway-server.js`, but shared mode remains opt-in and disabled unless explicitly configured. No production migration or secret has been applied.

Before enabling shared mode in staging:
1. Review migration `002_shared_rate_limit_buckets.sql`.
2. Back up staging and verify the restore procedure.
3. Provision a private, stable rate-limit HMAC secret in staging (at least 32 bytes).
4. Apply the migration to staging only.
5. Test limits across at least two application instances, including simultaneous requests and window expiry.
6. Add a controlled cleanup schedule for expired rows using `pruneExpiredRateLimitBuckets`.
7. Confirm the production database migration and rollback plan, then obtain explicit approval before production changes.

The migration is not run automatically at startup. The helper must not be enabled until the table exists in the target database.

## Application adapter

`worker/rate-limiter-adapter.js` selects the PostgreSQL limiter only when
`TRAPA_SHARED_RATE_LIMITING_ENABLED=true`. In that mode the Railway process
requires both `DATABASE_URL` and `TRAPA_RATE_LIMIT_KEY_SECRET` (at least 32 bytes);
missing configuration prevents startup rather than silently reverting to
per-process limits. Keep the flag unset or false until the staging migration,
secret, and multi-instance tests are complete. The default remains the existing
bounded in-memory limiter.

The adapter is covered by tests for both modes and for fail-fast configuration. Rate-limit identity is read from `X-Real-IP`, not a caller-controlled `CF-Connecting-IP` value or a manually parsed `X-Forwarded-For` chain. Railway's public HTTP edge states that it overwrites `X-Real-IP`; however, requests over private networking bypass that edge, so every service able to reach this listener in the same Railway environment must be treated as trusted. Do not expose this listener through an additional untrusted TCP proxy. See Railway's [client IP guidance](https://station.railway.com/questions/need-authoritative-client-ip-proxy-tru-090eac86) and [recent ingress clarification](https://station.railway.com/questions/trusted-x-real-ip-guarantees-and-private-fde0d3a5).
This is still draft code: no Railway variables have been changed, no migration
has been applied, and production continues to use its current configuration.

## Operational notes

- Defaults: five requests per key per 60-second fixed window.
- Window and maximum are configurable with bounded integer values.
- Only a 64-character keyed HMAC-SHA-256 digest is persisted, not the original caller key.
- Expired rows require scheduled cleanup; cleanup is deliberately not performed on every user request.
- A shared database counter does not replace endpoint-specific controls, abuse monitoring, email-provider limits, or edge/network protections.
