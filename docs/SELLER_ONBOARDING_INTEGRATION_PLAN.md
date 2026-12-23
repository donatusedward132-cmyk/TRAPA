# Seller onboarding integration plan

Status: development specification only. This file does not enable registration, change production, apply migrations, configure secrets, or publish a storefront.

## Goal

Connect the existing Storefront Studio form to the single seller-account and storefront API already implemented for the global marketplace. Do not create a second seller database, auth system, or publishing path.

## Existing API contract

All seller operations use the API origin configured by the deployment. Browser requests must use `credentials: "include"` after the shared-domain session prerequisite is satisfied.

1. Sign-in request:
   - `POST /api/account/sign-in`
   - JSON: `{ "email": "seller@example.com" }`
   - A generic accepted response is not proof that an email was delivered. The seller must use the one-time email link.
2. Session check:
   - `GET /api/account/me`
   - Returns `{ "account": { "email": "..." } }` when authenticated.
3. List the signed-in seller's shops:
   - `GET /api/account/stores`
   - Returns `{ "stores": [...] }`.
4. Create a draft shop:
   - `POST /api/account/stores`
   - JSON mapping from Storefront Studio:
     - `business` -> `businessName`
     - `category` -> `category`
     - `tagline` -> `tagline`
     - `description` -> `description`
     - `countryCode` -> `countryCode` (uppercase ISO alpha-2)
     - `currency` -> `currencyCode` (USD, EUR, GBP, ZAR only)
     - `phone` -> `whatsappNumber`
     - `website` -> `websiteUrl`
     - `location` -> `locationText`
   - Save the returned `store.id` and `store.slug`; do not infer an ID from a name or slug.
5. Create each listing:
   - `POST /api/account/stores/{businessId}/listings`
   - JSON: `{ "title": "...", "description": "...", "priceAmount": "12.50", "currencyCode": "ZAR", "imageUrl": "https://..." }`
   - `priceAmount` may be null/omitted when the seller wants customers to ask for a price.
   - The API accepts an HTTPS image URL, not the Studio's current base64 data URL.
6. Publish the shop only after an explicit seller action:
   - `POST /api/account/stores/{businessId}/publish`
7. Publish each listing only after the shop is published and after an explicit seller action:
   - `POST /api/account/stores/{businessId}/listings/{listingId}/publish`

## Important UI and data safeguards

- Keep local draft save, HTML download and PDF preview available independently of account sign-in.
- Add a clearly separate "Sign in to publish" / "Save to TRAPA" flow; never silently upload when a seller types.
- Show a review screen with the exact shop details and listing count before creating records.
- Create the shop and listings as drafts first. Do not call publish endpoints automatically.
- Explain that publishing makes the shop and its approved listings visible in public marketplace search.
- Handle API errors by status: 401 asks the seller to sign in again; 400 shows field validation; 403 means the website origin is not trusted/configured; 429 asks the seller to wait; 503 explains setup is not ready. Never show a false "published" success.
- Prevent duplicate creation on retries: retain returned server IDs and resume using those IDs; do not blindly repeat POST requests after a timeout.
- The Studio currently holds product photos as base64 data URLs. Do not send those to the listing API. Until an approved image-storage service and upload route exist, allow a listing to publish without a photo or accept a seller-supplied HTTPS image URL with clear validation. Do not place storage credentials in browser code.
- Preserve owner isolation; all shop/listing mutations must remain behind the server-side session and repository owner checks.
- Keep currency values restricted to USD, EUR, GBP and ZAR. Do not introduce NGN.
- Customer browsing remains free. The customer contacts the seller and arranges payment/fulfilment directly; TRAPA must not imply it processes orders or payments.

## Hard prerequisites before browser integration can be enabled

1. Review and manually apply database migrations 001 and 002 to a backed-up non-production database first.
2. Configure a private Resend API key, verified sender, database pool and rate limiter in a non-production environment.
3. Put the Studio and API on HTTPS origins under one shared registrable domain. The current GitHub Pages and Railway hostnames are cross-site; the existing SameSite=Lax session cookie is not a safe assumption for cross-site JavaScript fetches.
4. Set the exact `TRAPA_WEB_ORIGIN` only after the website domain is owned, verified and serving HTTPS. The API requires that exact origin for account mutations.
5. Test email sign-in, single-use verification, cookie persistence, logout, Android Chrome and owner-isolation using test accounts and non-production data.
6. Add privacy notice, seller terms, prohibited-listing/reporting workflow, support contact and account deletion process before public registration.

## Acceptance tests

- Unauthenticated seller cannot list, create or publish a shop/listing.
- A seller can see only their own shops.
- Seller A cannot create a listing under Seller B's shop or publish Seller B's records.
- Draft shop/listings do not appear in public search.
- Publishing a shop alone does not publish its draft listings.
- Published listings appear in public search with correct shop contact details and currency.
- Unsupported currency, invalid country code, non-HTTPS website/image URL, invalid price and oversized payload are rejected.
- A network timeout/retry does not silently create duplicate shops/listings.
- The UI never says payment, checkout, subscription, payout or earnings are active.

## Release boundary

This plan is not authorization to merge, deploy, run production migrations, configure production secrets, purchase a domain, enable paid services, or open public seller registration. Those actions require separate explicit approval.
