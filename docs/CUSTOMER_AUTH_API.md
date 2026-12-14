# TRAPA customer account API contract

## Status

This document describes the customer-account API implementation on draft pull requests. It does not mean the routes are deployed or enabled in production, create tables, send email, or authorize a production migration. The migration in `worker/migrations/001_user_accounts_and_projects.sql` remains unapplied. The implementation is still subject to review, first-party domain/CORS work, email-provider approval, database recovery proof and explicit release approval.

## Authentication model

TRAPA will use passwordless email verification for customer accounts. A user requests a short-lived sign-in link, verifies a single-use high-entropy token, and receives an opaque server-managed session cookie. The browser must never receive or store a database session token, session hash, or provider credential.

The transactional email provider is intentionally abstracted behind a server-only delivery function. The provider, sender domain, privacy terms and any cost require the founder's explicit approval before configuration or sending.

## Planned endpoints

### `POST /api/account/sign-in/request`

Request JSON:

```json
{ "email": "person@example.com" }
```

Expected behavior:
- Validate and normalize the email with the shared account-security helper.
- Apply request-size limits and independent per-IP and per-normalized-email throttles. Fail closed if protection is unavailable.
- Create or locate the account without revealing whether it already exists.
- Generate a cryptographically random, short-lived, single-use token; store only its SHA-256 hash.
- Deliver the raw token only through the approved transactional email provider. Never log the token or include project content.
- Return the same generic response for valid existing and new addresses, for example `202 { "message": "If the address can receive TRAPA sign-in email, instructions will be sent." }`.
- Do not create a session at this stage.

### `POST /api/account/sign-in/verify`

Request JSON:

```json
{ "token": "one-time-token-from-email" }
```

Expected behavior:
- Validate token shape and hash it server-side.
- In one database transaction, lock and verify the matching unconsumed challenge, check expiry and attempt limits, consume it exactly once, mark the email verified, create a fresh random session token and persist only its hash.
- Set the raw session token only in the `__Host-trapa_session` Secure, HttpOnly, SameSite=Lax cookie with Path=/ and no Domain attribute.
- Rotate/revoke any prior session as required by the final session policy.
- Return only minimal account metadata. Never return the session token or hash in JSON.
- Invalid, expired, consumed and unknown tokens must fail safely without exposing account existence.

### `GET /api/account/me`

- Resolve the account only from the validated session cookie and a non-revoked, unexpired database session.
- Return minimal account metadata or a generic unauthenticated response.
- Never accept a user ID or email from browser input as proof of identity.

### `POST /api/account/logout`

- Revoke the current database session, then clear the cookie using matching Secure, HttpOnly, SameSite and Path attributes.
- A failed revocation must not be reported as a successful sign-out.

## Implemented private-project route shape (draft branch)

- `GET /api/account/projects`: list only projects owned by the authenticated account.
- `POST /api/account/projects`: create a project; derive owner ID from the validated session, never from request JSON.
- `GET /api/account/projects/:id`: return only a project owned by the authenticated account.
- `PUT` or `PATCH /api/account/projects/:id`: update only a project owned by the authenticated account.
- `DELETE /api/account/projects/:id`: delete only a project owned by the authenticated account.

## Account data export and deletion (draft branch)

- `GET /api/account/export`: requires an authenticated session; returns only that account's profile and saved projects as a JSON attachment with `Cache-Control: no-store`. Session tokens, token hashes and provider credentials are not included.
- `DELETE /api/account`: requires the authenticated session to have been created within the previous 10 minutes. Missing, invalid, future-dated or older sessions are rejected; the server deletes only the authenticated account inside a database transaction. The account migration's foreign-key cascades are expected to remove related projects, sessions and sign-in challenges. On successful deletion, the session cookie is expired.
- The 10-minute freshness rule is a safeguard in the current draft implementation, not proof of production readiness. Keep account deletion disabled until the migration and cascade behavior are verified in staging, and test restore/recovery before production.

Every SQL read, update and delete must constrain both project ID and authenticated user ID. Use parameterized SQL, bounded payloads and generic not-found responses for non-owned projects. Keep existing local-browser projects on the device unless the user deliberately chooses cloud upload after a clear disclosure.

## Required tests before release

1. Email normalization and malformed/oversized request rejection.
2. Generic request response for both new and existing email addresses.
3. Per-IP and per-email throttling, resend cooldown and fail-closed behavior.
4. Challenge expiry, single-use consumption, bounded failed attempts and concurrent verification.
5. Session cookie attributes, session lookup, rotation, expiry, revocation and logout.
6. Two-account isolation for every project operation, including guessed IDs and owner-ID tampering.
7. Database failure, email delivery failure and provider timeout handling without leaking tokens or secrets.
8. Account export owner scope, no-store headers and omission of credentials/tokens.
9. Account deletion with fresh, stale, invalid and future-dated session timestamps; transactional deletion and verified cascades for projects, sessions and challenges.
10. End-to-end tests against a staging database and a verified restore before any production migration.

## Release gates

- No public registration before all authentication and project-isolation tests pass.
- No production schema change before explicit founder approval and a verified backup/restore.
- No email provider signup, domain verification, API key, paid plan or email sending before explicit founder approval.
- No payments, subscriptions, advertising activation or revenue claims are part of this account milestone.


## Browser origin and cookie deployment gate

The current public site origin (`https://donatusedward132-cmyk.github.io`) and API origin (`https://trapa-api-production.up.railway.app`) are cross-site. The current `SameSite=Lax` account cookie is not a valid cross-site `fetch` session design, and the current API CORS response does not grant credentialed requests. Do not enable customer sign-in against this topology.

Before customer accounts are activated, choose and verify a first-party domain arrangement that places the app and API under the same registrable site (for example, separate app and API subdomains). Then:

1. Serve the public app and API on the approved first-party domains over HTTPS.
2. Set an exact allowlist for the app origin; never use wildcard origins with credentials.
3. Add credentialed CORS only for those exact origins and use `credentials: include` in the browser client.
4. Keep the session cookie Secure and HttpOnly, with a deliberate SameSite policy for the verified domain arrangement. Do not broaden cookie scope with a Domain attribute unless the final design specifically requires and reviews it.
5. Keep strict Origin validation on every state-changing request and add CSRF tests for missing, untrusted, and trusted origins.
6. Test sign-in, refresh/navigation, logout, and session revocation on real supported mobile browsers before release.

A cross-site `SameSite=None` workaround is not the default recommendation: browser third-party-cookie restrictions can still break it. Domain ownership, DNS, certificate readiness, and any domain cost require founder approval. This section is a release gate, not a claim that authentication is implemented or live.
