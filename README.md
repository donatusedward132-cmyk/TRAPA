# TRAPA

**Discover businesses. Find products and services. Connect with sellers.**

TRAPA is being developed as a commercial technology platform: a searchable business directory and marketplace-style discovery service that helps customers find products, shops, and service providers, then contact the business or visit its own website.

## Product direction

The first release focuses on one simple customer journey:

1. A customer searches TRAPA for a product, business, or service.
2. TRAPA displays relevant business listings with useful details.
3. The customer opens the listing and contacts the seller or visits the seller's website.
4. Businesses can eventually claim or register listings and manage their published information, subject to verification and moderation.

The initial product is discovery and referral. TRAPA will not process a sale between customer and seller in the first release unless a later, separately approved checkout flow is built.

## Commercial model

Planned revenue opportunities, not active features:

- Paid business listings or promoted placement, clearly labelled.
- Optional business subscriptions for enhanced listing tools.
- Referral or advertising partnerships where the terms and tracking are transparent.
- Later digital products and services offered directly through TRAPA.

The private Founder Dashboard is intended to show the founder's own verified receipts, fees, refunds, settled amounts, and provider-confirmed available balance. It must never display estimated figures as real cash.

## Current technical foundation

- Public website: https://donatusedward132-cmyk.github.io/TRAPA/
- API service: https://trapa-api-production.up.railway.app
- PostgreSQL is connected to the Railway service.
- A private founder sign-in/dashboard foundation exists, but its figures are placeholders.
- The marketplace release, seller registration, live payments, subscriptions, advertising, and real founder earnings are not yet active.

A healthy website or API does not mean the marketplace is launched or earning money. See [docs/COMMERCIAL_PLATFORM_ROADMAP.md](docs/COMMERCIAL_PLATFORM_ROADMAP.md) for the build sequence and release gates.

## Release and safety rules

- Do not publish fake shops, products, prices, reviews, or earnings as real.
- Verify business ownership and moderate listings before publication.
- Clearly identify sponsored or promoted listings.
- Do not collect customer payments until an eligible provider, secure checkout, verified webhooks, refunds, and payout route have been tested.
- Do not apply database migrations or deploy marketplace changes to production without an explicit release approval.
- Keep customer data private and collect only what is needed.

## Previous preview

The existing public website and API contain earlier problem-solving functionality. That is legacy functionality, not the new commercial product direction. New development should prioritize the commercial marketplace and must not expand the old problem-solving feature set.
