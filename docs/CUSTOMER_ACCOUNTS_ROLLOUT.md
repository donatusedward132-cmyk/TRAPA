# TRAPA customer accounts and cloud-project rollout

## Current state

This document describes development-only foundations. It does not authorize deployment, database migration, email delivery, or changes to production data.

Implemented and covered by automated tests on the development branch:

- PostgreSQL schema for users, sign-in challenges, sessions and user-owned projects.
- Normalized email validation and high-entropy opaque tokens.
- SHA-256 token digests stored in PostgreSQL rather than raw bearer tokens.
- Secure host-only session-cookie formatting and session expiry/revocation helpers.
- Repository operations for one-time sign-in challenges, sessions, and user-owned project CRUD.
- Project payload size and title limits.

Not yet implemented or verified:

- HTTP routes that expose customer sign-in and project operations.
- A verified email-delivery provider and sender identity.
- Browser sign-in, sign-out, session renewal and account UI.
- Business workspace integration to save/load cloud projects.
- A production database migration, backup/restore rehearsal, or end-to-end account test.
- Abuse monitoring, customer support and account deletion workflow.

The current customer workspace saves drafts in browser-local storage only. It does not offer cloud accounts.

## Required architecture before enabling accounts

1. Keep account and project endpoints on the authenticated TRAPA API; never expose database credentials to the browser.
2. Send sign-in links only through a configured transactional email provider. The raw challenge token may be included in the email link once; never return it from the API, write it to logs, or store it in plaintext.
3. Use HTTPS-only, HttpOnly, Secure, SameSite=Lax, host-only session cookies. Validate the request origin and protect state-changing cookie-authenticated routes against CSRF.
4. Derive the project owner exclusively from the verified server-side session. Never accept a customer/user ID from the browser as authority.
5. Ensure every project read, update and delete is scoped by both project ID and authenticated user ID.
6. Apply rate limits to sign-in requests, token verification and project mutations. Avoid revealing whether an email address already has an account.
7. Add retention, export and account-deletion rules, plus a privacy notice explaining what data is stored and how it can be deleted.

## Safe rollout gates

- Build and test the HTTP routes against a disposable development database.
- Configure and verify email delivery using a test sender and controlled recipient.
- Test invalid, expired, replayed and brute-force sign-in attempts; cookie flags; CSRF/origin rejection; and cross-account project access.
- Test project size limits, malformed JSON and concurrent updates.
- Review the migration, take and verify a production backup, and obtain explicit owner approval before applying it to production.
- Deploy only after the owner approves; verify health and rollback readiness before inviting customers.

## Explicit no-go conditions

Do not run the migration against the live Railway PostgreSQL database as part of routine development. Do not enable customer sign-up until email delivery, account routes, privacy controls and end-to-end tests are ready. Do not describe local browser drafts as cloud-saved projects. Do not add payment collection or promise withdrawals as part of this account milestone.


## Deployment-origin decision (required before browser sign-in)

The current public website is hosted on `github.io` while the API is hosted on `railway.app`. These are different sites. A browser session cookie scoped to the API host is not automatically available to frontend requests from the GitHub Pages site, and ordinary cross-origin CORS permission does not by itself make cookie authentication work. Do not weaken cookie settings or add wildcard credentialed CORS to work around this.

Before enabling customer sign-in, choose and test one of these deployment arrangements:

- Serve the website and API under the same site, with the API behind a same-origin reverse proxy; or
- Move both to controlled custom domains under the same registrable site, then configure exact-origin CORS with credentials, Secure/HttpOnly cookies, CSRF protections, and browser integration tests.

The current GitHub Pages + Railway arrangement remains suitable for the public business workspace and non-cookie AI requests, but customer session routes must remain disabled until the browser-origin design is resolved. This is a security and reliability gate, not a reason to relax cookie protections.

## Email provider gate

Account sign-in also remains disabled until a transactional email provider, verified sender domain/address, delivery status handling, and abuse controls are configured. The API must return a generic accepted response and must never expose a sign-in token to the browser. A test recipient must be used for the first end-to-end verification.
