# Seller account and sign-in setup

This is an implementation guide for the draft seller-account API. It is not a claim that seller registration is live.

## Required services

- PostgreSQL with migrations `001_user_accounts_and_projects.sql` and `002_business_storefronts.sql` reviewed and applied in order through a controlled, backed-up migration.
- A server-side Resend account/API key for transactional sign-in email.
- A verified sender address/domain accepted by Resend.
- The Worker database pool and rate limiter bindings.

Configure these values as hosting secrets/variables, never in Git:

- `RESEND_API_KEY`: private Resend API key.
- `TRAPA_EMAIL_FROM`: verified sender, for example `TRAPA <login@your-verified-domain>`.
- Existing `TRAPA_DB_POOL`: PostgreSQL pool with both `query()` and `connect()`.
- Existing `TRAPA_RATE_LIMITER`: rate limiter binding.
- `TRAPA_WEB_ORIGIN`: optional exact HTTPS website origin for the future shared-domain setup, for example `https://www.trapa.market`. It must be an origin only (no path, credentials, or trailing slash). When configured, only that exact origin receives credentialed CORS. Leave it unset until the domain is owned, verified, and serving HTTPS.

The GitHub Pages preview remains an allowed non-credentialed origin for public preview/API checks; it does not receive credentialed seller-session access. Never use wildcard origins with credentials.

Do not use a personal email password or put a provider key in website JavaScript.

## Account API

- `POST /api/account/sign-in` with JSON `{"email":"person@example.com"}`: sends a single-use sign-in link. The response never contains the link/token and uses a generic response to reduce account enumeration.
- `GET /api/account/verify?token=...`: validates the link format and displays a confirmation page only; it does not consume the one-time challenge or create a session. This protects links from email security scanners that automatically open URLs.
- `POST /api/account/verify` (form submission from that confirmation page): validates and consumes the one-time challenge, creates the server-side session, sets the Secure, HttpOnly session cookie, and redirects to the Storefront Studio on the configured website origin.
- `GET /api/account/me`: returns the signed-in email only.
- `POST /api/account/logout`: revokes the server-side session and clears the cookie.

The challenge expires after 15 minutes; sessions expire after seven days. PostgreSQL stores SHA-256 hashes of challenge and session tokens, not their raw values.

## Seller API

All seller routes require a valid, verified email session:

- `GET /api/account/stores`: list the signed-in owner's storefronts.
- `POST /api/account/stores`: create a draft storefront.
- `POST /api/account/stores/:businessId/listings`: create a draft listing.
- `POST /api/account/stores/:businessId/publish`: publish the owner's storefront.
- `POST /api/account/stores/:businessId/listings/:listingId/publish`: publish a listing only after its storefront is published.

Public discovery remains separate and returns published businesses/listings only. Prices and currencies are restricted to USD, EUR, GBP and ZAR.

## Domain and browser-session requirement

The current public preview is hosted on GitHub Pages while the API is hosted separately. Those are cross-site origins. The current `SameSite=Lax` session cookie is suitable for the API's own same-site browsing flow but will not reliably accompany cross-site JavaScript fetches from the GitHub Pages preview.

Before enabling account actions in the browser, move the public site and API onto a shared registrable domain (for example, a branded site domain with an API subdomain), then configure credentialed CORS for the exact site origin and test cookie behavior on real Android browsers. Do not weaken cookie security or switch to browser-stored bearer tokens as a shortcut.

## Safe activation order

1. Verify the email sender and API key in the hosting dashboard.
2. Back up PostgreSQL and review/apply migration 001, then migration 002 manually.
3. Test sign-in delivery and single-use link verification in a non-production environment.
4. Configure the shared site/API domain and validate Android cookie behavior.
5. Connect the seller UI and run end-to-end owner-isolation tests.
6. Only then consider enabling real seller registration. No migration, production secret, live deployment, or public launch is authorized by this document.

The email provider may charge for delivery. Do not enable public sign-in until abuse limits, sender verification, privacy notice, account deletion process, and support contact are ready.
