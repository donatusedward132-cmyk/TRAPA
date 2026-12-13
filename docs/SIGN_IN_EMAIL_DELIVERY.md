# TRAPA sign-in email delivery adapter

This change adds a provider-neutral email delivery boundary. It does not select
or connect an email company, send real messages, add credentials, or activate
customer accounts.

## How it works

- The account repository creates a high-entropy, short-lived challenge and
  stores only its SHA-256 digest.
- A future server route may pass the raw challenge to this adapter.
- The deployment supplies an email transport and a sign-in URL builder.
- The adapter validates the recipient, token format, expiry, HTTPS URL, and an
  explicit allowlist of exact HTTPS origins supplied by the deployment.
- The adapter sends a plain-text and HTML email and returns only
  `{ sent: true }`; it does not return the provider response or token.
- Provider failures are replaced with a generic error so provider response
  details are not accidentally exposed to callers.

## Before integration

1. Choose and review a transactional email provider, including current pricing,
   privacy terms, sender-domain verification, and account requirements.
2. Store provider credentials only in the private hosting environment.
3. Implement the actual sign-in verification page/route and ensure its URL
   builder points to that verified HTTPS route. Configure only exact HTTPS
   origins controlled by TRAPA in the adapter allowlist; do not use wildcards.
4. Wire delivery only into a server-side account route. Never return the raw
   challenge to a browser, include it in logs, or expose it in analytics.
5. Keep account registration disabled until the database migration, shared
   throttling, email delivery, CORS/CSRF design, privacy notice, and staging
   security tests have all passed.
6. Test delivery, expiry, replay, concurrency, generic responses, and abuse
   limits in staging before requesting explicit approval for production.

The injected transport is intentionally an interface, not a live integration.
Passing unit tests do not mean email delivery or customer sign-in is available
in the deployed TRAPA app.
