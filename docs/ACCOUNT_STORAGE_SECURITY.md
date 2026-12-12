# TRAPA user accounts and private project storage

## Decision and current status

This document defines the security requirements for the next account milestone. The SQL migration in [worker/migrations/001_user_accounts_and_projects.sql](../worker/migrations/001_user_accounts_and_projects.sql) is a reviewed starting schema only. It has **not** been applied to production, and no public user-account or cloud-project feature is active.

TRAPA must not collect passwords or pretend accounts work before a complete authentication and recovery flow exists. A passwordless email sign-in flow is the proposed first option, but it depends on selecting and configuring a transactional email provider. No provider is selected or configured yet. Do not send authentication links or codes until delivery, abuse controls, privacy disclosures, and account recovery have been tested.

## Data model

- `trapa_users`: normalized unique email and verification timestamp.
- `trapa_auth_challenges`: one-time sign-in or email-verification challenge hashes, expiry and consumption. Store only a cryptographic hash of a high-entropy random token, never the raw token.
- `trapa_sessions`: hashed opaque session tokens, expiry and revocation. Browser cookies must be Secure, HttpOnly and SameSite; raw session tokens must never be stored in the database.
- `trapa_projects`: project payloads owned by a user, with size limits and a user/update index.

Deleting a user cascades to their challenges, sessions and projects. A production deletion flow must first confirm the user's identity, explain the effect, complete deletion, and report success only after the database confirms it.

## Mandatory authorization rules

1. Resolve the account from a validated server-side session, never from a submitted `user_id`, email, project owner field, or browser storage.
2. Every project read, update and delete must include both the project identifier and the authenticated session's user ID in the SQL predicate.
3. Project creation must derive `user_id` from the authenticated session on the server.
4. Return a generic not-found response when a project is not owned by the current account; do not reveal whether another user's project exists.
5. Use parameterized SQL for every user-controlled value.
6. Limit request body size, project count, payload size, request rate, and authentication attempts. Fail closed if abuse protection is unavailable.
7. Do not log email sign-in tokens, session tokens, project payloads, or provider secrets.
8. Use short-lived one-time email challenges, constant-time hash comparison where applicable, single-use consumption, and resend throttling.
9. Provide session revocation, sign-out, account export and verified account deletion before broad launch.
10. Keep local-only projects local until the user deliberately chooses to upload them and accepts a clear cloud-storage notice.

## Session cookie and lifecycle helpers

The shared security module now provides tested helpers for a seven-day maximum session-cookie lifetime, a `__Host-` cookie with Secure/HttpOnly/SameSite=Lax attributes, strict single-cookie parsing, cookie clearing, and expiry/revocation checks. These are reusable primitives only: they do not create database sessions, authenticate requests, revoke rows, or activate customer sign-in. Route integration must hash the token before storage, look up only non-revoked unexpired sessions, rotate tokens after verification, and revoke the current session on sign-out. The account-auth storage layer now consumes a one-time verified sign-in challenge and inserts the hashed session in the same database transaction, with a seven-day maximum expiry; this is a tested helper, not an active public sign-in route. Before browser integration, verify the exact deployed frontend origin. The Railway frontend (`trapa-production.up.railway.app`) and Railway API (`trapa-api-production.up.railway.app`) are sibling subdomains under `railway.app`, so requests between them are cross-origin but normally same-site; `SameSite=Lax` can be sent on same-site fetches when the frontend uses `credentials: "include"` and the API returns credentialed CORS headers for the exact allowed origin. The GitHub Pages frontend is a different site, so its cross-site fetches will not carry a `SameSite=Lax` cookie; `SameSite=None` also depends on third-party-cookie policy and may be blocked. Prefer the Railway frontend or a same-origin reverse proxy, and test real Android Chrome and installed-PWA behavior.

## Migration and rollout gates

- Confirm PostgreSQL version, backup/restore procedure and migration permissions.
- Review this schema and add migration rollback/restore instructions.
- Choose and configure an email delivery provider; keep its key in Railway only.
- Integrate the tested fail-closed route guard into challenge creation and consumption; add enumeration-safe response handling, delivery queuing, email provider integration, verification, session rotation/revocation, and end-to-end abuse tests.
- Implement owner-scoped project APIs and tests for cross-account access denial.
- Add privacy notice, export, deletion and support processes.
- Apply migration to a staging database first; test restore and deletion.
- Apply to production only after explicit owner approval and a verified backup.
- Run end-to-end tests with two separate test accounts before enabling public signup.

## Explicit non-goals

This milestone does not configure payments, subscriptions, payouts, public registration, or expose the founder dashboard. It does not authorize any production database change. The existing local browser project library remains device-only.


## Phone notifications and sign-in alerts

The service worker now has a limited push-notification display and click handler for the installed PWA. It truncates untrusted title/body text, rejects navigation outside the TRAPA app scope, and never treats a push notification as proof of identity.

**This is not end-to-end push delivery yet.** No browser push subscription is collected or stored, no VAPID keys are configured, and no push-sending service is connected. Android native push (for a future Play Store app) would need its own Firebase Cloud Messaging integration.

Before enabling notification opt-in:
- Ask permission only after a clear user action and explain what alerts are sent.
- Create and store each browser push subscription against the authenticated user account; never trust a user ID supplied by the browser.
- Encrypt or tightly restrict subscription endpoint/key storage and provide an easy opt-out and subscription deletion.
- Configure VAPID public/private keys as server secrets; never expose the private key.
- Send only generic sign-in/security alerts; never include sign-in codes, passwords, private project content or sensitive personal details in notification text.
- Rate-limit sends, handle expired subscriptions, and prevent notification endpoints from becoming an SSRF path.
- A notification is an alert, not authentication. Require a separate, expiring, single-use sign-in link or equivalent verification before creating a session.
- Test permission denial, revoked permission, duplicate subscriptions, invalid payloads, external-link payloads, and delivery failure.



## Push subscription storage design

The follow-on migration [002_push_subscriptions.sql](../worker/migrations/002_push_subscriptions.sql) defines per-account browser subscriptions. It depends on the user table from migration 001 and is not applied automatically.

- A subscription must be created only after the user has a verified, authenticated TRAPA session and explicitly opts in.
- Store a SHA-256 endpoint hash for uniqueness/lookups, and encrypt the endpoint, P-256 public key and authentication secret with authenticated encryption (AES-256-GCM) before database insertion.
- Keep the encryption key and VAPID private key only in Railway secrets. Use a versioned encryption-key format so key rotation can be planned; never put secrets in GitHub or logs.
- Bind each subscription to the user ID taken from the validated server session. Never accept an owner/user ID from request JSON.
- Support authenticated revocation and account-deletion cascade. Remove subscriptions when a push provider reports an expired/unregistered endpoint.
- Before sending, decrypt only on the server, validate endpoint scheme/host against the Web Push endpoint rules to prevent SSRF, use strict outbound timeouts and rate limits, and never return endpoint/key material to the browser.
- Do not store a subscription or send a notification until account authentication, key management, rate limiting and privacy controls are implemented and tested.



## Railway client-IP trust boundary

The Railway Node adapter derives its rate-limit address from the single, valid `X-Real-IP` value supplied by Railway's public HTTP edge. It must not select the first item in `X-Forwarded-For`, because Railway does not promise a fixed hop count or ordering for that header. The adapter removes any incoming `CF-Connecting-IP` value and sets it only from the validated `X-Real-IP` value. If the value is absent or malformed, the request uses the existing conservative fallback key rather than trusting a client-supplied alternative.

This trust has an explicit boundary: Railway says its public edge overwrites `X-Real-IP`, but requests over `*.railway.internal` bypass that edge and can supply arbitrary headers. Railway does not provide a signed ingress header, edge-only listener, or stable proxy CIDR to distinguish those requests. Therefore, every service in the same Railway project environment that can reach the API listener must be trusted, and no untrusted service or TCP proxy may share that path. If that environment trust boundary changes, revisit rate limiting before enabling public account authentication. An IP is also not a durable user identity; account-level and per-email controls remain necessary for authentication.

The current adapter change is a safeguard for public-edge traffic, not a complete distributed abuse-control system. The in-memory limiter remains per-process and must not be treated as sufficient protection for public authentication.

A shared PostgreSQL rate-limit storage helper, purpose-separated HMAC key helper, and authentication route guard are now included in the account-storage draft. Keys are derived separately for each authentication purpose and each dimension (trusted IP or normalized email), using a server secret of at least 32 bytes. The IP helper accepts only a single valid IP string; callers must pass the Railway adapter's trusted edge IP, never a browser-supplied forwarded header. The store uses a single atomic upsert per key and a database-clock fixed window, so raw IP/email identifiers are not stored in the counter table. The route guard applies independent per-IP and normalized-per-email limits, uses separate attempt and resend scopes, limits resend to one per email per minute, and fails closed if the shared store is unavailable. The current helper defaults are 20 attempts per IP per 15 minutes, 5 attempts per email per hour, and 30 resend requests per IP per 15 minutes; these are provisional policy values and must be tuned with monitoring before public launch. Routes must return the same outward acceptance response for eligible known and unknown email addresses, and must not expose account existence, verification status, or provider/storage errors. The helper is not wired to public routes, and the migration remains unapplied. A bounded expired-key pruning helper is provided for a scheduled maintenance task; retention and monitoring must be configured before launch. Do not mistake this storage primitive for a complete abuse policy: resend cooldowns, enumeration-safe responses, recovery, alerting, and end-to-end tests remain required.


## Railway PostgreSQL TLS verification

The Railway `postgres-ssl` image stores its public CA certificate at `/var/lib/postgresql/data/certs/root.crt` and logs its SHA-256 fingerprint on each boot. The CA private key is `root.key`; it must never leave the database service. The public certificate can be read from a Railway shell with `cat /var/lib/postgresql/data/certs/root.crt`. Before trusting a copy, compare its SHA-256 fingerprint with the fingerprint printed in the database deployment logs. Do not trust a certificate fetched over an unverified network without this comparison.

The API adapter now supports a Railway variable named `TRAPA_DB_CA_CERT`. When it contains the verified PEM CA certificate, the Node PostgreSQL client uses that CA and `rejectUnauthorized: true`, which verifies both the certificate chain and the server hostname. The certificate SAN must include the hostname used by `DATABASE_URL`; prefer the Railway private hostname when the API and database are in the same environment. Never copy `root.key` or `server.key` into the API service.

If `TRAPA_DB_CA_CERT` is absent or malformed, the adapter retains the previous `rejectUnauthorized: false` compatibility mode and logs only that CA verification is not configured. This is an interim compatibility path, **not verified server identity**. Do not enable public accounts or store private user projects until the verified CA is configured and a real connection test succeeds. The helper has CI coverage for both strict and compatibility configurations; no production variable or database setting has been changed by this code update.

## Authentication attempt controls

The unused `failed_attempts` column has been removed from the initial schema and challenge-consumption SQL; TRAPA does not claim to have a per-challenge failed-attempt lockout. Challenge tokens are 256-bit random values whose SHA-256 digests are stored, making blind guessing impractical, but this does not replace abuse controls. No public challenge-creation or consumption routes are active. Before any such routes are enabled, implement and test shared, concurrency-safe per-IP and per-email rate limits, resend cooldowns, enumeration-safe responses, monitoring, and a clear recovery path.


## Project quota status

The storage helper enforces a maximum of 100 projects per account. Project creation runs in a database transaction, acquires a PostgreSQL transaction-scoped advisory lock keyed by the authenticated account ID, counts that account's projects after acquiring the lock, and inserts only when the count is below 100. Concurrent calls through this helper for the same account are serialized; different accounts use different locks. The lock is held until commit or rollback. The project payload is separately capped at 7,000 UTF-8 bytes, and list responses are limited to 100 rows. The list limit is not itself a quota. All project creation must go through this helper; any future direct database writer or alternate service must use the same account lock and transaction protocol or be denied INSERT privileges. Tests cover the lock/count/insert/commit order and rejection at the quota. This is an application-writer quota, not a database trigger that protects against privileged manual SQL.
