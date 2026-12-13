# TRAPA customer account API contract

## Status

This is an implementation contract for the customer-account milestone. It does not activate routes, create tables, send email, or authorize a production migration. The migration in `worker/migrations/001_user_accounts_and_projects.sql` remains unapplied. All routes described below are planned until implemented and tested.

## Authentication model

TRAPA will use passwordless email verification for customer accounts. A user requests a short-lived sign-in link, verifies a single-use high-entropy token, and receives an opaque server-managed session cookie. The browser must never receive or store a database session token, session hash, or provider credential.

The transactional email provider is intentionally abstracted behind a server-only delivery function. The provider, sender domain, privacy terms and any cost require the founder's explicit approval before configuration or sending.

## Planned endpoints

### `POST /api/account/request-sign-in`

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

### `POST /api/account/verify`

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

## Planned private-project API

- `GET /api/projects`: list only projects owned by the authenticated account.
- `POST /api/projects`: create a project; derive owner ID from the validated session, never from request JSON.
- `GET /api/projects/:id`: return only a project owned by the authenticated account.
- `PUT /api/projects/:id`: update only a project owned by the authenticated account.
- `DELETE /api/projects/:id`: delete only a project owned by the authenticated account.

Every SQL read, update and delete must constrain both project ID and authenticated user ID. Use parameterized SQL, bounded payloads and generic not-found responses for non-owned projects. Keep existing local-browser projects on the device unless the user deliberately chooses cloud upload after a clear disclosure.

## Required tests before release

1. Email normalization and malformed/oversized request rejection.
2. Generic request response for both new and existing email addresses.
3. Per-IP and per-email throttling, resend cooldown and fail-closed behavior.
4. Challenge expiry, single-use consumption, bounded failed attempts and concurrent verification.
5. Session cookie attributes, session lookup, rotation, expiry, revocation and logout.
6. Two-account isolation for every project operation, including guessed IDs and owner-ID tampering.
7. Database failure, email delivery failure and provider timeout handling without leaking tokens or secrets.
8. Account export and verified deletion, including cascaded project/session/challenge deletion.
9. End-to-end tests against a staging database and a verified restore before any production migration.

## Release gates

- No public registration before all authentication and project-isolation tests pass.
- No production schema change before explicit founder approval and a verified backup/restore.
- No email provider signup, domain verification, API key, paid plan or email sending before explicit founder approval.
- No payments, subscriptions, advertising activation or revenue claims are part of this account milestone.
