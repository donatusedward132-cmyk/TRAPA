# TRAPA commercial marketplace roadmap

Last reviewed: 22 December 2026.

This document is the current product roadmap and supersedes older TRAPA plans that describe the original problem-solving workspace.

## Product promise

TRAPA is a global marketplace where independent businesses can create storefronts for products and services, and customers can discover those businesses and contact them. The first version is a discovery and seller-contact marketplace, not a full ecommerce payment processor.

## Commercial model

- Browsing and discovering businesses: free.
- Seller subscriptions: planned paid tools and visibility options, introduced only after seller value is proven.
- Sponsored business/product placements: planned, clearly labelled and never disguised as ordinary ranking.
- Third-party advertising: optional secondary revenue, only after provider approval, privacy/consent review and policy compliance.
- Transaction fees: future option only if TRAPA later operates a real checkout and can support refunds, disputes and seller payouts.

Do not promise earnings per view, visitor or listing. Revenue exists only when a provider confirms a payable event. No fake traffic, forced clicks, misleading ads or hidden sponsored ranking.

## Approved currencies

Only USD, EUR, GBP and ZAR may be offered for storefront prices and future TRAPA subscriptions. South African customers may be offered ZAR. International customers may be offered USD, EUR or GBP where the selected payment provider supports the country and currency. NGN and all other currencies are excluded unless the owner explicitly approves a change.

A displayed currency is not proof that a provider can charge, settle or pay out in that currency. Store the original transaction currency and amount; keep conversion estimates separate from actual provider settlement records.

## Global category coverage

- The category system is intended to support the full 164-category catalogue across products and services from the initial marketplace release; categories are classification options, not a claim that sellers in those categories have already registered.
- Initial seller-acquisition priority: (1) perfume and beauty, (2) fashion and accessories, (3) electronics and technology, (4) furniture and home goods, and (5) professional and digital services.
- These five priorities guide early onboarding and merchandising only. They do not restrict customers or sellers to those categories; the wider catalogue remains discoverable as businesses join.
- Category labels should be shared consistently by seller setup, public search filters, storefront records and moderation tools. Avoid separate conflicting category lists in the seller and customer interfaces.
- Country availability and payment support are separate from category availability: a category may be listed globally even where TRAPA has not yet activated payments or local seller support.

## Build phases

### Phase 1 — useful discovery preview
- Mobile-first home and marketplace pages.
- Search, categories, business profiles and product/service listings.
- Clear seller contact routes: WhatsApp, phone, website or shop location.
- Search-engine metadata and shareable storefront URLs.
- Demo listings clearly marked as examples until real seller onboarding is available.

### Phase 2 — secure seller onboarding
- Seller email sign-in and account recovery.
- Seller-owned storefront and listing management.
- Secure sessions, owner isolation, rate limiting and auditability.
- Seller terms, privacy notice, account deletion and support contact.
- Listing reporting, moderation and prohibited-item controls.
- Honest seller-verification status; never use a verified badge before checks are completed.

Activation gate: shared website/API domain, secure browser cookie testing on Android and desktop, reviewed database migrations, verified email sender, and non-production end-to-end tests. Never weaken cookie security to avoid the shared-domain requirement.

### Phase 3 — real marketplace catalogue
- Seller-controlled published products/services.
- Price and availability update timestamps.
- Country, city and delivery/service-area details.
- Search and filters backed by published records.
- Customer feedback/reporting and seller support procedures.
- Basic analytics that avoid exposing private customer information.

### Phase 4 — first monetization
- Validate that sellers receive useful customer enquiries before charging them.
- Introduce a simple seller subscription with clear price, billing interval, renewal, cancellation and refund terms.
- Consider sponsored placement only with clear labels and frequency/ranking controls.
- Add a third-party ad provider only after publisher eligibility, consent, privacy, content and payout terms are verified.
- Keep browsing free; do not block ordinary discovery behind a subscription.

### Phase 5 — payments and founder accounting
- Choose a payment provider only after checking supported countries, currencies, fees, identity requirements, tax obligations and payout eligibility.
- Test checkout, cancellation, refunds and signed webhooks in sandbox mode.
- Build an immutable, provider-referenced revenue ledger.
- Founder Dashboard must show only the owner's own money: total received, today's income, monthly income and available/withdrawable balance.
- Separate gross receipts, provider fees, refunds, pending/held funds, available payout and paid withdrawals.
- Phone notifications must be triggered only by verified provider events.
- Never claim money is withdrawable until the provider confirms availability and a verified payout account is connected.

### Phase 6 — international growth
- Expand country coverage only where seller onboarding, customer support, privacy, consumer rules, currency and payment support have been checked.
- Improve translations and local discovery.
- Build partnerships and organic seller/customer acquisition.
- Add order management, delivery tracking or in-platform checkout only when demand and operational support justify them.

## Current engineering status — 22 December 2026

Implemented on the development branch:
- Marketplace and Storefront Studio preview pages.
- Shared 164-category global catalogue used by seller Storefront Studio and customer marketplace category filters; five launch-priority groups are surfaced on the marketplace.
- Public API routes for published storefront discovery.
- Seller account and owner-scoped storefront API code.
- Database migration files for user accounts and storefronts.
- Currency allowlist tests for USD, EUR, GBP and ZAR.
- Automated validation workflow; latest validation run for the current development commit completed successfully (run 51099616950; all 20 validation steps passed).
- Shared category-catalogue regression test verifies all 164 options, uniqueness, category-group membership, and the 60-character backend limit.

Not activated in production:
- Seller database migrations.
- Seller email sign-in and hosted account UI.
- Shared custom domain and cross-site session flow.
- Real seller verification/moderation.
- Payment provider, checkout, subscriptions, ad provider or sponsored listings.
- Verified revenue ledger, payouts or founder phone notifications.

The latest development PR is draft #56. Automated checks passing does not mean the changes are deployed or that these services are live.

## Release and spending controls

- Keep development work on the draft branch until reviewed.
- Do not merge or deploy without the owner's explicit approval.
- Do not apply production migrations, configure production secrets, buy a domain, upgrade a hosting plan, enable paid provider usage or accept customer money without explicit approval.
- Never ask the owner to paste API keys, passwords, bank credentials or recovery codes into chat.
- Keep the founder's personal identity and contact details private on public pages while providing truthful identity information to banks, payment providers and authorities when legally required.

## Business targets

The founder's goal is to build a sustainable business and reach R10,000 per month by December 2027. This is an ambition, not a forecast or guarantee. Review actual active sellers, customer enquiries, paid conversion, churn, refunds, provider fees, operating costs and net cash monthly. Do not treat downloads, page views, sign-ups or projected ad impressions as revenue.
