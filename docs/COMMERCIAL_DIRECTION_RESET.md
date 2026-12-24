# TRAPA commercial direction reset

Last reviewed: 24 December 2026.

## Direction

TRAPA's active business direction is a commercial technology platform. The previous problem-solving-platform direction is not the product roadmap and must not be used to propose new features.

The commercial roadmap focuses on:
1. A searchable directory/marketplace where a customer can search for a product or service (for example, a bag) and see approved businesses, contact details, website links and product information.
2. Business listings and referrals, with clear disclosure when a listing is sponsored.
3. A simple first paid offer, introduced only after its value, price and delivery process are validated.
4. Advertising and subscriptions only when there is a real audience and an approved payment route.
5. A private founder dashboard for verified earnings, provider-held balances, fees, refunds, payouts and payment notifications.
6. International discovery, with country and currency kept explicit.

## First marketplace release

The first version should be a trustworthy directory, not a complicated multi-vendor checkout:
- Customers can search approved listings by product/service terms, category and country.
- Each result identifies the business and provides only business-approved public contact details and website/product links.
- TRAPA does not claim to sell, stock, ship or guarantee a listed product.
- A business must be approved before its listing is public.
- Sponsored placement must be visibly labelled and must not silently change ordinary search results.
- Listing prices are optional and must include an ISO currency code; do not convert currencies without a sourced exchange rate.
- No customer payment is collected by this directory-only release.

## Data foundation added on the feature branch

worker/migrations/003_business_directory.sql defines:
- Business profiles with a moderation status.
- Product/service listings linked to a business.
- Country, city, category, search terms, optional price/currency and product URL.
- Separate listing approval and promotion-payment states.
- Indexes for public discovery and search terms.

This is a schema foundation only. It does not yet provide seller registration, seller editing, public search endpoints, moderation screens, payment collection, paid promotion or real revenue.

## Safe implementation sequence

1. Review the schema and add migration tests.
2. Implement read-only public search that returns approved listings only.
3. Implement founder-only moderation and audit records.
4. Add seller registration and listing submission only after seller authentication, privacy, spam controls and removal processes are ready.
5. Test search, moderation and abuse cases on the feature branch.
6. Validate the first paid offer and provider eligibility.
7. Connect checkout and provider webhooks only after the provider confirms onboarding and payout requirements.
8. Add provider-sourced payment records and private notifications to the Founder Dashboard.
9. Ask the founder before merging to main, applying production migrations, enabling live payments or deploying.

## Earnings integrity and money holding

- The dashboard may show demonstration amounts only when clearly labelled as test/demo data.
- Real earnings must come from verified customer payments and provider reconciliation.
- The dashboard is not a wallet or custodian. The payment provider or regulated financial institution holds funds under its own terms.
- No provider has yet been confirmed to hold funds until April 2028 or 2029 and then pay them to a Nigerian account.
- Never advertise a promised holding period or Nigerian payout route until the provider confirms it in writing and completes required verification.
- No live payment provider is connected; no TRAPA earnings are verified.

## Status labels

Use these labels in internal updates:
- Planned: documented, not implemented.
- Built on branch: code exists outside production.
- Tested: automated or manual test evidence exists.
- Deployed: running in the intended environment.
- Revenue-generating: real customer payments have been verified and reconciled.

Never describe one status as another.
