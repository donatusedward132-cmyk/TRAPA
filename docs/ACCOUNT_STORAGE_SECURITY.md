# TRAPA user accounts and private project storage

## Decision and current status

This document defines the security requirements for the next account milestone. The SQL migration in [worker/migrations/001_user_accounts_and_projects.sql](../worker/migrations/001_user_accounts_and_projects.sql) is a reviewed starting schema only. It has **not** been applied to production, and no public user-account or cloud-project feature is active.

TRAPA must not collect passwords or pretend accounts work before a complete authentication and recovery flow exists. A passwordless email sign-in flow is the proposed first option, but it depends on selecting and configuring a transactional email provider. No provider is selected or configured yet. Do not send authentication links or codes until delivery, abuse controls, privacy disclosures, and account recovery have been tested.

## Email delivery decision — required before implementation

The first customer sign-in option remains passwordless email verification. No email delivery vendor has been selected, connected or paid for. Before choosing one, compare providers against these requirements:

- Explicit support for transactional authentication messages and the intended sender domain.
- Ability to verify the sender domain with DNS records controlled by the founder.
- Published pricing, free-tier limits, overage charges and account suspension rules; no paid plan or recurring charge without the founder's approval.
- Delivery and bounce reporting without exposing sign-in tokens in logs or analytics.
- Data-processing terms, retention controls, subprocessors and regional/privacy documentation suitable for the first launch countries.
- A clear account recovery and support route if a user cannot receive email.

Implementation requirements after provider approval:
- Keep API credentials only in Railway service secrets; never commit them or send them to the browser.
- Send short-lived, single-use sign-in links using high-entropy tokens; store only SHA-256 token hashes.
- Use a generic response for sign-in requests so the endpoint does not reveal whether an email is registered.
- Apply per-IP and per-email throttling, resend cooldowns, bounded challenge attempts and request-size limits.
- Do not include user project content or sensitive details in authentication emails.
- Do not enable public signup until delivery, verification, session rotation, sign-out, revocation, account deletion and two-account isolation tests pass.

The founder must approve the selected provider, sender-domain setup and any cost before credentials are added or messages are sent.

## Data model

- `trapa_users`: normalized unique email and verification timestamp.
- `trapa_auth_challenges`: one-time sign-in or email-verification challenge hashes, expiry, consumption and bounded failed-attempt count. Store only a cryptographic hash of a high-entropy random token, never the raw token.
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

The shared security module now provides tested helpers for a seven-day maximum session-cookie lifetime, a `__Host-` cookie with Secure/HttpOnly/SameSite=Lax attributes, strict single-cookie parsing, cookie clearing, and expiry/revocation checks. These are reusable primitives only: they do not create database sessions, authenticate requests, revoke rows, or activate customer sign-in. Route integration must hash the token before storage, look up only non-revoked unexpired sessions, rotate tokens after verification, and revoke the current session on sign-out.

## Migration and rollout gates

- Confirm PostgreSQL version, backup/restore procedure and migration permissions.
- Review this schema and add migration rollback/restore instructions.
- Choose and configure an email delivery provider; keep its key in Railway only.
- Implement challenge creation, email delivery, verification, session rotation/revocation and rate limiting.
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



## Initial transactional email provider shortlist — 13 December 2026

A preliminary public-pricing check identifies two candidates for a low-volume pilot. This is a shortlist, not a vendor selection or authorization to create an account, verify a domain, add credentials, or send messages.

| Provider | Published free allowance checked 13 December 2026 | Relevant limitation / consideration |
|---|---:|---|
| Resend | 3,000 transactional emails per month; 100 per day; $0/month | 30-day data retention is listed on the pricing page. The daily cap may constrain login bursts. |
| Brevo | 300 email sends per day; $0/month | Free-plan emails include Brevo branding; transactional email is listed among the free-plan features. |

Official pricing and plan references:
- Resend: https://resend.com/pricing
- Brevo plan details: https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans
- Brevo free-plan limits: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan

Preliminary engineering view: Resend appears to be a simple first candidate for a small authentication-email pilot because it advertises a free plan without a credit card and a transactional-email API. Brevo remains a valid alternative where a higher daily allowance matters more than branded footer presentation. Neither has been checked for TRAPA account eligibility, regional data-processing suitability, verified-domain readiness, or actual deliverability. Recheck all terms and limits immediately before any decision.

No provider has been selected. The founder must explicitly approve the vendor, domain, privacy terms and any charges before signup/configuration or production use. A free allowance is not a guarantee of deliverability or permanent availability.

## Cross-origin session architecture blocker — 17 December 2026

The current public frontend and API are on different sites:

- Frontend: `https://donatusedward132-cmyk.github.io`
- API: `https://trapa-api-production.up.railway.app`

The existing account cookie helper intentionally uses a `__Host-` cookie with `SameSite=Lax`. That is a safe default for same-site navigation, but it will not be sent on ordinary cross-site `fetch()` requests from the GitHub Pages frontend to the Railway API. A top-level email-link visit can set an API-host cookie, but that alone does not make the cookie available to cross-site frontend API calls. Simply changing the cookie to `SameSite=None` is not an acceptable assumed fix: it requires credentialed CORS and remains vulnerable to browser third-party-cookie restrictions.

**Do not wire customer sign-in or cloud-project APIs into the current frontend/API topology yet.** Before implementation, choose and test one supported architecture:

1. Put the frontend and API behind founder-controlled custom hostnames on the same registrable site (for example, an app hostname and an API hostname under one domain), with strict credentialed CORS and exact origin allowlisting; or
2. Serve/proxy the frontend and authenticated API through one origin, so the browser uses a same-origin session cookie.

The founder must control and approve any domain purchase or DNS changes. Do not invent a domain, alter the live site, weaken cookie attributes, or expose bearer session tokens to browser JavaScript to work around this issue.

Required proof before enabling accounts:
- Browser test on the actual chosen production-like hostnames that signs in, sends an authenticated API request, refreshes the page, and signs out.
- Confirm the cookie is Secure, HttpOnly, host-only, and has the intended SameSite policy.
- Verify a second account cannot read or modify the first account's projects.
- Verify rejected origins cannot read credentialed responses and that no authentication token appears in URLs after verification or in logs.

