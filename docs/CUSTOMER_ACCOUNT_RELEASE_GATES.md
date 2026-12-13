# Customer Account Release Gates

Status: engineering plan only. This document does not enable registration, apply a database migration, send email, or change production settings.

## Goal

Introduce customer accounts only after the sign-in and project-storage flow has been integrated, tested in a staging environment, and reviewed for privacy and abuse resistance.

## Required implementation sequence

1. Add account routes to the Worker only after the route handlers, repository functions, and security helpers have dedicated tests.
2. Require the PostgreSQL pool and required configuration. If a dependency is unavailable, account routes must fail closed; they must not silently fall back to insecure local or in-memory accounts.
3. Implement `POST /api/account/request-sign-in` with normalized email validation, per-IP and per-email throttling, generic responses that do not reveal whether an account exists, and email delivery of a single-use high-entropy challenge.
4. Implement `POST /api/account/verify` so the challenge is single-use, expiry is enforced, and the raw session token is issued only as a Secure, HttpOnly, SameSite cookie. Never return session tokens or token hashes in JSON or logs.
5. Implement `GET /api/account/me` and `POST /api/account/logout`; logout must revoke the server-side session and clear the cookie using matching attributes.
6. Implement project list/create/read/update/delete routes. Every query must be scoped to the authenticated user ID; never trust a user ID supplied by the browser.
7. Add export and account deletion flows. Deletion must revoke sessions and remove or safely anonymize account-owned records according to a documented retention policy.
8. Add explicit origin/CSRF protections appropriate to cookie-authenticated state-changing requests. Confirm CORS origins are exact and do not use wildcard credentials.
9. Add operational safeguards: structured logs without personal secrets, bounded request sizes, shared rate limiting suitable for multiple replicas, monitoring, and safe generic error responses.

## Required automated tests

- Request validation, email normalization, generic response parity, and rate-limit behavior.
- Missing database, email provider, or required configuration fails closed.
- Challenge expiry, replay, wrong-token handling, and concurrent verification attempts.
- Session cookie attributes, malformed cookies, expiry, revocation, and logout.
- Unauthenticated access is rejected; a user cannot read, update, or delete another user's projects.
- CSRF/origin rejection for state-changing cookie-authenticated routes.
- Export and deletion behavior, including session revocation.
- No token, password, API key, or sensitive customer data appears in logs or response bodies.

## Staging and production gates

- Select an email provider only after reviewing current pricing, privacy terms, sender-domain requirements, and regional availability. No provider is selected or approved by this document.
- Configure secrets through the hosting provider's private variable manager; never commit secrets or paste them into chat.
- Apply migrations only to a staging database first. Verify backup and restore before any production migration.
- Run end-to-end tests against staging, including email delivery, mobile browser behavior, session persistence, logout, export, and deletion.
- Review privacy notice, terms, support contact, data retention, incident response, and user deletion process before inviting real customers.
- Obtain explicit founder approval before production migration, public registration, paid provider activation, or sending real customer email.

## Current boundary

The account repository, security helpers, SQL migration, and API contract are groundwork, not a live customer-account service. Until all gates above are satisfied, keep public registration disabled and do not collect customer account data.
