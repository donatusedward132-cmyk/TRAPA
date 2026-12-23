# TRAPA

**Discover businesses. Find products and services. Connect with sellers.**

TRAPA is being developed as a commercial business-discovery marketplace. Independent businesses will be able to create storefronts, publish products and services, and become discoverable by customers.

## Product direction

- Public discovery of published business storefronts.
- Business categories, search and country filters.
- Seller accounts with secure email sign-in.
- Owner-controlled storefront and listing creation and publishing.
- Customer contact through seller-provided business channels.
- Later: seller subscriptions, clearly labelled sponsored placements, supported payment processing and a private founder earnings dashboard.

TRAPA is not being developed as a problem-solving platform. Marketplace features and business revenue are the product focus.

## Current live website

https://donatusedward132-cmyk.github.io/TRAPA/

The live website is the existing production version. The commercial marketplace release is still in development and has not been merged or deployed. Do not assume that the marketplace, seller registration, cloud publishing, checkout, subscriptions or founder earnings are live.

## Development status

The current marketplace work is maintained on the `commercial-storefront-studio` branch and reviewed in [Pull Request #56](https://github.com/donatusedward132-cmyk/TRAPA/pull/56).

Implemented in the development branch:
- Public API routes that return published storefronts only.
- Owner-scoped seller account, storefront and listing operations.
- Storefront Studio prototype for preparing a local business-page preview.
- Currency allowlist: USD, EUR, GBP and ZAR.
- Secure email sign-in challenge and session primitives.
- One-time sign-in confirmation that does not consume links on automated email-scanner GET requests.
- Automated checks for API safety, database repositories, account security, storefront UI and privacy boundaries.

Not yet activated in production:
- Custom website/API domain and verified email sender.
- Seller registration and storefront publishing end-to-end.
- Production seller database migrations and moderation/review process.
- Hosted public storefront catalogue.
- Subscriptions, checkout, advertising revenue or payment ledger.
- Real founder earnings, withdrawal balance or payment notifications.

## Release safeguards

The development branch is not production. No merge, production deployment, production database migration, domain purchase or paid payment-provider activation should happen without explicit owner approval.

A feature is not considered live merely because code exists or automated tests pass. Production readiness requires reviewed migrations, configured services, end-to-end tests and a verified deployment.

## Revenue principles

TRAPA will not display invented earnings, traffic, customer activity or payment balances. Sponsored placements must be clearly labelled. Payment and withdrawal information must come from a connected provider and its verified transaction records. Country, currency, fees, identity checks and payout support must be confirmed before a payment provider is selected.

The current planned display currencies are USD, EUR, GBP and ZAR. Additional currencies require an explicit product decision.

## Development

See [docs/COMMERCIAL_MARKETPLACE_ROADMAP.md](docs/COMMERCIAL_MARKETPLACE_ROADMAP.md) for the phased marketplace roadmap and release gates.

Never commit API keys, passwords, payment details, signing keys or other secrets. Keep provider credentials in server-side secret storage.
