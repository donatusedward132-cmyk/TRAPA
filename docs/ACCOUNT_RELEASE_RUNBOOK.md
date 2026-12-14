# TRAPA customer account release runbook

## Purpose and current status

This runbook defines the order for moving customer accounts from implementation to a controlled release. It is a planning and verification document, not evidence that any gate has passed.

At the time this runbook was added:

- The customer account repository, security helpers and API route implementation are present on draft pull requests, not on the production release.
- Account export and transactional deletion are implemented on draft PR #23; deletion requires a session created within the previous 10 minutes. This is code under review, not a live customer feature.
- The account database migration is not applied to production; production PostgreSQL was last audited with no customer account tables.
- No transactional email provider is selected or configured.
- The current GitHub Pages website and Railway API use cross-site origins; the documented cookie/CORS release gate is unresolved.
- A verified production backup/restore procedure has not been established. The last Railway audit found no scheduled/manual backups and PITR disabled; confirm current plan eligibility and costs before any change.

Do not describe customer registration, email sign-in, cloud project storage, or account recovery as live until the relevant end-to-end checks pass.

### Integration and browser-security review — 2026-12-14

A source review of the current PR #23 head found two additional release blockers:

- `worker/sign-in-email.js` contains a provider-neutral email-delivery adapter, but the reviewed `worker/index.js` does not import or instantiate it and no production email transport is configured. Treat email delivery as unimplemented until a provider is explicitly approved, credentials and sender-domain controls are configured, the adapter is wired through the Worker entry point, and end-to-end delivery and token-redaction tests pass.
- `worker/account-api.js` exports a `createAccountApi()` handler, but the reviewed `worker/index.js` does not import or invoke that handler. The account routes therefore are not reachable through the deployed Worker entry point in this branch. Treat the account API as isolated implementation until an explicit, tested integration is added.
- The account handler's `OPTIONS` response currently returns only no-store headers; it does not provide an exact `Access-Control-Allow-Origin`, credential allowance, or allowed request headers/methods. The main Worker CORS helper also does not enable credentialed requests. Browser sign-in using an HttpOnly session cookie therefore must remain disabled until the approved first-party domain design, exact-origin credentialed CORS, preflight behavior, and fetch `credentials: include` are implemented and tested together.

A second preflight issue exists at the Worker entry point: `worker/index.js` handles every `OPTIONS` request before any route dispatch, and its current shared CORS helper allows only `GET, POST, OPTIONS` and does not send `Access-Control-Allow-Credentials`. If the account handler were simply called after that global preflight block, account `PATCH`/`PUT`/`DELETE` requests and cookie credentials would still fail browser preflight. The integration must deliberately route account preflight through one reviewed CORS policy (or safely extend the shared policy) and test the complete method/header matrix; do not add a permissive wildcard or allow credentials for unrelated endpoints.

The current tests exercise `createAccountApi()` directly in `worker/account-api.test.js`; the reviewed `worker/index.test.js` contains no account-route dispatch or account-cookie browser-preflight integration tests. Add Worker-level tests before wiring the handler: prove account paths reach the handler only when explicitly enabled, prove disabled mode returns a safe unavailable response, and exercise the actual global `OPTIONS` path for the approved origin, requested methods and headers. Also prove unrelated API routes do not inherit credentialed CORS headers. Unit tests of the isolated handler alone cannot establish that the deployed entry point is correctly integrated.

The account handler currently derives its IP rate-limit key from `CF-Connecting-IP`. Before production integration, verify the actual deployed edge topology and prove that this header is set or overwritten by a trusted proxy and cannot be supplied or preserved from an untrusted direct client. If the Worker can be reached outside that trusted edge, do not trust this header as-is; use the hosting platform's documented client-IP signal or a trusted-proxy configuration. Never switch to another client-supplied forwarding header without proving its provenance. Add a test for the selected trusted-IP source and retain fail-closed behavior when it is absent or the limiter fails.

The account handler also deliberately fails closed while disabled, while its configured rate limiter is unavailable, or while its allowed origin is invalid. Preserve those fail-closed behaviors. Do not enable the account feature flag or apply the migration as a workaround for missing integration or CORS configuration.

## Gate 1 — Approve the hosting and domain design

Founder decisions required:

- Choose and approve the first-party app and API domain names. A clean target design is one registrable domain with separate app and API subdomains (for example, `app.<approved-domain>` and `api.<approved-domain>`); this is a design example, not a claim that a domain is available or owned.
- Confirm whether the existing GitHub Pages URL will remain a public landing page only, while authenticated app traffic moves to the approved first-party app domain.
- Confirm domain ownership, registrar, DNS access, renewal cost and certificate arrangements.
- Approve any domain purchase or paid hosting change before spending.

Engineering checks:

- Serve both app and API over HTTPS under the approved first-party site, with both subdomains under the same registrable domain so the browser treats them as same-site.
- Configure exact-origin CORS; never combine wildcard origins with credentials.
- Use credentialed browser requests only for the approved app origin.
- Keep the session cookie Secure and HttpOnly, with a reviewed SameSite policy and no unnecessary Domain attribute.
- Retain strict Origin checks for state-changing routes.
- Test sign-in, navigation, refresh, logout and revoked sessions on supported mobile browsers.

Do not solve the current cross-site deployment mismatch by casually changing the cookie to SameSite=None. Third-party-cookie restrictions can still prevent reliable sessions.

## Gate 2 — Complete customer API implementation

Implement and test the contract in `CUSTOMER_AUTH_API.md`:

- Request sign-in with generic responses that do not disclose whether an email has an account.
- Deliver one-time sign-in tokens only through an approved server-side email adapter.
- Verify tokens transactionally and create sessions without returning raw session tokens to browser JavaScript.
- Resolve identity only from the validated session cookie.
- Revoke sessions and clear cookies on logout.
- Implement owner-scoped project list, create, read, update and delete operations.

Security requirements:

- Bound request bodies and project payloads.
- Apply independent per-IP and per-normalized-email throttles; fail closed if required protection is unavailable.
- Never log raw challenge tokens, session tokens, email-provider credentials or private project content.
- Use parameterized SQL and derive project ownership exclusively from the authenticated session.
- Return generic not-found responses for projects that do not belong to the current account.
- Implement account export and verified account deletion before describing the account service as complete. Deletion must require a recently created session (currently a 10-minute limit in draft PR #23), reject stale or invalid session timestamps, delete only the authenticated user's record transactionally, and clear the session cookie.
- Keep account routes disabled until the hosting, email, migration and recovery gates have passed.

Test invalid, expired, replayed and concurrently verified challenges; database failures; email-provider failures; session expiry and revocation; and two-account project isolation.

## Gate 3 — Approve email delivery

Founder approval required before selecting or signing up for a provider, verifying a sender domain, adding credentials, incurring charges or sending real messages.

Before launch:

- Confirm provider pricing, sending limits, data handling and account ownership.
- Verify the sender domain and required DNS records.
- Store the API credential only in the server environment.
- Test delivery, expiry, resend cooldown, bounce/provider failure and abuse throttles.
- Ensure email content contains only the minimum sign-in information and no user project content.

## Gate 4 — Prove database recovery before migration

Do not apply the customer-account migration to production until:

- A backup has been created using an available, approved method.
- The backup is stored separately from the production database where supported.
- A restore has been completed into an isolated test database.
- The restored database has been checked for expected schema and representative data.
- The recovery steps, retention period, access controls and recovery owner are documented.
- Any plan upgrade or paid backup feature has been explicitly approved.

A backup is not considered verified merely because a backup job reports success; restoration must be tested.

### Recorded production baseline — 2026-12-13

The read-only Railway audit found the production PostgreSQL service is a standalone PostgreSQL 18 database with a 500 MB volume and approximately 101.8 MB used. No application tables were present; the account migration was not applied. No volume backups or backup schedules were listed, and point-in-time recovery was disabled. The Railway workspace was on a trial plan at the time of the audit. This is a dated snapshot, not a permanent guarantee; repeat the audit immediately before any migration.

### Required recovery rehearsal

1. Confirm the target environment and database identity; do not run migration SQL against production during the rehearsal.
2. Obtain explicit approval for the backup method and any plan change or charge. If the available platform backup feature requires a paid plan, stop and request approval rather than upgrading.
3. Create a consistent backup and place a protected copy in storage separate from the production database. Restrict access and do not put credentials or backup contents in GitHub.
4. Restore that backup into an isolated, non-production database. Keep the production database untouched.
5. Verify the restored PostgreSQL version, expected baseline schema, table counts and representative records. For an account-migration rehearsal, separately verify that deleting a test user cascades only to that user's projects, sessions and sign-in challenges, and that another test user's records remain intact.
6. Record backup time, restore time, backup size, integrity/checksum evidence where available, verification results, retention and the person responsible for recovery.
7. Mark this gate passed only after the isolated restore and data checks succeed. If a restore cannot be completed, stop: do not apply the account migration or open registration.

Because the last audit found no customer account tables and no application tables at all, there is currently no account dataset to protect with this migration. That does not remove the need to prove a recovery path before customer data is accepted.

## Gate 5 — Staging migration and end-to-end verification

- Apply the account migration to a non-production database first.
- Run migration checks and the complete account/project test suite.
- Verify registration, email verification, cookie behavior, session revocation and project isolation in a real browser.
- Confirm existing local-only briefs remain on the user's device unless the user deliberately chooses to upload them.
- Test account export and deletion, including related challenges, sessions and projects.
- Review logs and responses for accidental exposure of tokens, credentials or personal data.

## Gate 6 — Controlled release

- Obtain explicit founder approval for the production migration and release.
- Apply the reviewed migration once, using a recorded deployment/change plan.
- Keep registration closed until production smoke tests pass.
- Invite a small pilot group; monitor errors, abuse limits, email delivery and database health.
- Maintain a rollback and incident-response procedure.
- Expand access only after the pilot results and recovery process are reviewed.

## Separate future business approvals

Payments, subscriptions, advertising, public founder details and app-store publication are outside this account release. They require separate product, legal, provider, identity/KYC, privacy and cost decisions. Do not collect or hold customer payments as part of this milestone.

## Release decision record

For each gate, record: owner, approval date, evidence or test run, unresolved risks, and explicit go/no-go decision. A gate remains **not passed** until its evidence is recorded and reviewed.
