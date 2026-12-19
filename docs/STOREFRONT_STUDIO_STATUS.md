# TRAPA Storefront Studio — development status

Last checked: 19 December 2026.

## Current product direction

TRAPA is being developed as a global commercial marketplace. Independent businesses should be able to publish product and service storefronts; customers should be able to discover businesses and contact them directly. The old problem-solving workspace is not the current product direction.

## Storefront Studio preview

The development branch contains a local storefront builder with:
- Business name, type, tagline, description and location/service-area fields.
- Product/service listings with descriptions, prices and optional photos.
- Optional WhatsApp and HTTPS website contact details.
- Mobile-friendly live preview, local browser draft storage, standalone HTML download and print/PDF.
- Currency options restricted to USD, EUR, GBP and ZAR. NGN and all other currencies are excluded unless the owner approves a change.

The preview is not a hosted seller account. Local drafts remain in the current browser and do not sync across devices.

## Marketplace preview

The customer-facing marketplace page demonstrates search, category filtering and product cards. Its listings are illustrative demo content, not real merchants, live stock or verified offers. Public marketplace discovery API routes have been implemented on the development branch and return published records only when the required database is available.

## Seller backend status

The development branch includes:
- Seller email sign-in challenge and verification routes.
- Hashed one-time challenge/session tokens and server-side sessions.
- Owner-scoped storefront and listing create/publish routes.
- Public lookup of published storefronts and listings.
- Rate limiting and fail-closed behavior when required services are unavailable.

These are code-level implementations, not a live seller-registration service. Database migrations 001 and 002 have not been applied to production. Email delivery credentials/sender are not configured for production. The current GitHub Pages website and Railway API are cross-site, so the secure browser session cookie flow needs a shared registrable domain and Android browser testing before the seller UI can be connected.

## Not live

- Public seller registration or cross-device seller accounts.
- Verified seller identity or moderation workflow.
- Live stock/inventory synchronization.
- Customer orders, checkout, card collection or payment processing.
- Seller subscriptions, sponsored listings, ad network or ad revenue.
- Payment webhooks, verified revenue ledger, founder earnings or withdrawals.
- Phone payment notifications.

Do not show a live checkout button or claim TRAPA accepts customer payments. Until in-platform checkout exists, any future marketplace contact flow must clearly state that customers arrange payment and fulfilment directly with the seller.

## Next build priorities

1. Finish and test the marketplace customer experience using real API response shapes, while keeping demo content visibly labelled.
2. Add seller trust and listing-quality controls: report listing, clear update timestamps, accurate availability/price labels and a review/moderation workflow.
3. Resolve shared-domain and secure session prerequisites before connecting seller sign-in UI.
4. Prepare reviewed privacy, seller terms, prohibited-listing rules, support and account deletion processes.
5. Only after the above, test real seller onboarding and public catalogue publication in a non-production environment.

## Release boundary

All changes remain on the development branch and draft PR #56. The live website is unchanged. Do not merge, deploy, apply production migrations, configure production secrets, purchase a domain or enable paid services without the owner's explicit approval.
