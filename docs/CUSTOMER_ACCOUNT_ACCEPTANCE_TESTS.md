# TRAPA customer account acceptance tests

Status: specification only. These checks are not evidence that customer accounts are implemented or enabled.

This checklist is the release test contract for passwordless customer accounts and private project storage. It supplements CUSTOMER_AUTH_API.md and ACCOUNT_RELEASE_RUNBOOK.md.

## 1. Sign-in request
- [ ] Accept only POST with JSON and a bounded request body.
- [ ] Normalize email consistently before lookup or rate limiting.
- [ ] Return the same public response for an existing and a new email address; do not expose account existence.
- [ ] Apply independent shared limits by trusted client IP and normalized email. Fail closed if the shared limiter is unavailable.
- [ ] Create a cryptographically random, short-lived, single-use challenge. Persist only its digest.
- [ ] Send the raw challenge only through the approved email transport. Never return it, log it, or persist it in plaintext.
- [ ] If delivery fails, return a generic response and ensure the unusable challenge cannot be used to establish a session.

## 2. Email verification and session
- [ ] Accept only POST with JSON; reject missing, malformed, expired, consumed, or unknown tokens with the same generic error.
- [ ] Consume the challenge atomically so two concurrent verification requests cannot both succeed.
- [ ] Store only a digest of the opaque session token.
- [ ] Set the session only in a Secure, HttpOnly, host-only cookie with a deliberately chosen SameSite policy tested on supported mobile browsers.
- [ ] Never place a session token in JSON, a URL, local storage, analytics, or logs.
- [ ] Enforce a bounded session lifetime and revoke the session on logout.
- [ ] Require the exact approved Origin on every state-changing account request; reject missing and unapproved origins.
- [ ] Use exact credentialed CORS origins only after the approved first-party domain design is live. Do not enable cross-site cookies as a shortcut.

## 3. Private project ownership
- [ ] GET /api/projects returns only the authenticated user's projects.
- [ ] POST /api/projects validates title and payload size and assigns ownership from the server-side session, never from client-supplied user_id.
- [ ] GET /api/projects/:id, PUT /api/projects/:id, and DELETE /api/projects/:id always include both project ID and authenticated user ID in the database predicate.
- [ ] A project owned by another account returns a non-disclosing not-found response.
- [ ] Reject invalid IDs, malformed JSON, oversized payloads, unsupported content types, and unexpected fields.
- [ ] Add tests proving two accounts cannot list, read, update, or delete each other's projects.

## 4. Account privacy and lifecycle
- [ ] Provide a clear privacy notice before collecting account data.
- [ ] Provide account export in a documented, machine-readable format.
- [ ] Provide account deletion that revokes sessions and removes or irreversibly anonymizes account-owned records according to the published retention policy.
- [ ] Ensure email addresses and project content are not included in routine application logs.
- [ ] Document retention, backups, deletion timing, and support contact before public signup.

## 5. Database and recovery
- [ ] Review the account migration against the target PostgreSQL version.
- [ ] Apply migrations only through an explicit, reviewed release step; never run schema creation from a customer request or ordinary app startup.
- [ ] Take an approved backup before migration.
- [ ] Restore the backup into an isolated database and verify schema, account rows, and project rows before migration is approved.
- [ ] Test migration rollback or a documented forward-recovery plan.

## 6. Release gates
Customer sign-in must remain disabled until all of the following are true:
1. A first-party HTTPS domain arrangement is approved and deployed for the website and API.
2. Exact Origin validation, credentialed CORS, cookie settings, and CSRF behavior pass tests on Android Chrome and other supported browsers.
3. An email provider, sender domain, data handling, and costs are reviewed and explicitly approved by the founder.
4. Shared rate limiting is configured and tested across multiple API instances.
5. The database migration, backup, and isolated restore are verified.
6. All tests above pass in staging, followed by a separately approved production release and rollback plan.

## Current implementation boundary
The repository currently contains account repository/security helpers, a migration, and a provider-neutral email delivery adapter. This checklist does not imply that customer routes, real email sending, account export/deletion, production migrations, or customer sessions are live. Keep production unchanged until the release gates are explicitly satisfied.