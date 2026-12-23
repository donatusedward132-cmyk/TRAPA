# TRAPA Commercial Platform Direction

Status: working product direction and implementation gate, not a claim that these features are live.

This document supersedes the earlier problem-solving-platform product direction for future TRAPA commercial development. Do not expand the problem-brief, solution-generator, or problem-solver feature set as the product roadmap. Preserve existing production code until a separately reviewed replacement is ready; do not remove or overwrite production features as part of this planning change.

## Product purpose

TRAPA is a global commercial technology platform that helps customers discover products, services, and businesses, and helps businesses gain visibility and customers. TRAPA may earn revenue from clearly priced business subscriptions, promoted listings/advertising, referral arrangements where lawful and disclosed, and selected digital services.

The marketplace model is discovery and referral: a customer searches for an item or service, TRAPA presents relevant participating businesses and their public shop/contact/website details, and the customer proceeds to the business. Do not imply that TRAPA stocks, sells, fulfils, or guarantees third-party products unless a later, separately approved transaction model actually provides that capability.

## Commercial principles

- Build for international customers and business listings from the start; launch in manageable supported markets first.
- Support ZAR, USD, EUR and GBP where the selected provider and business setup lawfully support them. Do not add NGN as a target currency.
- No fabricated customers, sales, subscriptions, ad impressions, balances, or payout figures.
- Do not charge a customer or business until pricing, terms, cancellation/refund handling, support, payment verification and lawful payout arrangements are ready.
- No paid billing, new paid infrastructure, provider account, legal declaration, custom-domain purchase, or production release without the owner's explicit approval.
- Do not expose founder-only financial data, payment secrets, or customer personal data to public users.
- The owner wants low-effort operation: routine listing moderation, payment reconciliation, renewal reminders and notifications should be automated where safe, with human approval only for genuinely necessary decisions.
- Founder dashboard is private and displays only the founder's verified business earnings and actionable alerts. It is not a customer subscription-management console.

## Revenue sequence

1. Business directory and searchable product/service listings with clear contact, website and location details.
2. A simple paid business visibility product (for example, a clearly labelled featured listing or business subscription) after demand and provider eligibility are tested.
3. Referral/lead attribution and disclosed referral fees only where a measurable agreement exists.
4. Carefully labelled advertising after privacy, consent, provider-policy and payout reviews.
5. Additional digital services and international expansion after the first revenue path is proven.

Choose the smallest offer that can be delivered reliably and has a clear buyer. Do not build a large collection of monetization features before validating one paid offer.

## Founder money dashboard

The private founder view must read verified provider records and show:
- total received (gross and net clearly distinguished);
- income received today and this month;
- payment fees, refunds and chargebacks;
- provider-confirmed available/withdrawable balance and payout status;
- subscription/featured-listing revenue and advertising/referral revenue separately;
- a transaction history with timestamps, currency, source and provider reference;
- clear zero/empty states until real records exist.

Never calculate a withdrawable balance from an unverified local counter. Never call money "TRAPA-held" when it is held by a payment provider. The dashboard must not expose bank details or let the founder manage customer upgrades.

## Notifications

Phone notifications are for real events only: verified payment received, refund/chargeback, payout status change, or an owner approval genuinely required. Implement authenticated opt-in/out, encrypted push subscription storage, secure server-side delivery credentials, expiry cleanup, and delivery tests. A notification must link to the private founder area and must not include sensitive payment details on the lock screen. Until the complete flow passes an end-to-end device test, label push as not active.

## Implementation gates

### Gate A — current-state and product reset
- Audit the current repository and production services before changing architecture.
- Keep changes on a feature branch; no direct production overwrite.
- Replace outdated public product messaging only after the new customer journey exists and is reviewed.
- Identify the smallest useful listing/search journey and its data model.

### Gate B — marketplace MVP
- Public business profiles and product/service listings with owner-managed publishing.
- Search/filter by category, country/region and item/service keywords.
- Clear outbound website/contact actions and listing freshness/moderation.
- Basic abuse reporting, privacy notice, terms, business verification level and takedown process.
- Tests for listing ownership, public/private fields, search, abuse limits and mobile usability.

### Gate C — first paid offer
- Validate one paid offer and its price with prospective businesses before coding irreversible billing.
- Compare payment providers against business eligibility, supported countries/currencies, fees, recurring payments, refunds, webhooks, settlement and available payout methods.
- Obtain owner approval for provider account setup, paid billing and payout arrangement.
- Implement hosted checkout, signed webhook verification, idempotency, refunds/cancellations and reconciliation.
- Test in provider sandbox before any live charge.

### Gate D — private founder dashboard and notifications
- Authenticate founder access and enforce server-side authorization on every endpoint.
- Read verified transactions from provider events/API; reconcile webhook events and provider records.
- Add dashboard summaries, transaction ledger and secure push notifications.
- Verify Android Chrome/PWA delivery and opt-out, expired subscription and failure paths.

### Gate E — controlled launch
- Pilot with a small number of real businesses.
- Measure search-to-contact clicks, listing activation, paid conversion, retention, refunds and support issues.
- Launch internationally only in markets where legal, payment and payout requirements are satisfied.
- Report actual verified revenue separately from targets and forecasts.

## Current known baseline (must be refreshed before implementation)

The repository has a GitHub Pages PWA and a Railway API/PostgreSQL deployment. The latest known founder dashboard is a private placeholder showing R0.00 and explicitly stating payments are not connected. The latest known Railway production API and Postgres deployments were healthy on 23 December 2026; that does not prove the commercial marketplace, customer accounts, push notifications, payment processing or payouts are live.

The prior release-readiness documentation described a problem-solving product and marked payments, subscriptions, real earnings and payouts as not connected. This commercial direction must be treated as the new product roadmap. Verify live service state, current branch head, migrations and latest deployments again before making implementation or release claims.

## Reporting format

For every milestone, report one of: planned, coded, automated tests passed, staging-tested, deployed, live end-to-end verified, or revenue verified. State blockers and owner-only actions plainly. Never say "finished", "connected", "earning", or "sending notifications" unless the corresponding live end-to-end evidence exists.
