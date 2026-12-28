# TRAPA early-revenue MVP

## Objective
Reach the first legitimate TRAPA revenue with the smallest safe commercial release. Revenue is not guaranteed; this plan prioritizes a testable offer and avoids pretending that visits or dashboard figures are income.

## First offer: promoted business listing
1. Allow a business to create a basic listing for free during the pilot.
2. Offer an optional promoted placement with a clearly stated price and duration (for example, a 30-day promotion). Do not activate charging until the price, terms, refund handling, and payment provider are approved.
3. Label promoted results clearly. Do not sell ranking in ordinary search without disclosure.
4. Record each order with business, plan, amount, currency, payment-provider reference, payment status, start/end dates, and refund status.
5. Activate promotion only after a verified payment webhook; never trust a browser success page alone.

## Minimum launch sequence
- Validate the existing listings migration and automated tests.
- Finish and test seller sign-in, listing submission, and admin approval.
- Build a simple public search/results page and business detail page.
- Pilot with a small set of real businesses and confirm their permission to publish contact details.
- Add one paid promotion product and a checkout flow in test mode.
- Connect a supported payment provider only after payout-account eligibility and fees are confirmed.
- Test successful, failed, duplicate, delayed, and refunded payments before accepting live money.

## Founder earnings dashboard: truth rules
- Show only provider-confirmed payments as received revenue.
- Separate gross sales, provider fees, refunds, net payouts, and available balance.
- Do not call an amount withdrawable until the provider/bank confirms payout availability.
- Store provider transaction IDs and timestamps for reconciliation.
- Show zero or "not connected" when no real payment integration exists; never seed demo balances into the live dashboard.

## What not to build first
- Broad ad network, complex subscriptions, multiple currencies at checkout, or a large category catalogue.
- Do not apply migrations or deploy to production as part of this planning document.
- Do not promise a first customer or a specific income date.

## First pilot success criteria
- A real seller can publish an approved listing.
- A customer can find the listing and contact the business.
- A business can purchase a clearly labelled promotion through a verified payment flow.
- The Founder Dashboard reconciles the provider transaction and payout accurately.
