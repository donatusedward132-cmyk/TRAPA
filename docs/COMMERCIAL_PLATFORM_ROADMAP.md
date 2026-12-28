# TRAPA commercial platform roadmap

Last reviewed: 28 December 2026.

## Product definition

TRAPA is a commercial technology business. Its first product is a searchable business directory with marketplace-style product and service discovery.

A customer should be able to search for an item such as a bag, see relevant shops or sellers, compare the basic listing information, and contact the seller or visit the seller's own website. TRAPA initially introduces customers to businesses; it does not need to hold stock or process the seller's transaction.

Do not develop the former problem-solving platform as the product direction. Existing problem-solving code is legacy and should not receive new feature investment.

## First release: business discovery

### Customer experience
- Search by product, business name, category, and service.
- Browse business listings with name, description, category, country/city, contact method, and official website where supplied.
- Open a listing and follow a seller-controlled contact or website link.
- Clearly show when information was last updated and whether a listing is verified.
- Provide useful empty states and report-listing controls.

### Business experience
- Business registration and sign-in.
- Create and edit a listing.
- Submit a listing for review.
- Publish only after required checks and moderation.
- Claim an existing listing only after ownership verification.
- Provide clear listing rules, prohibited-content handling, and a way to report inaccurate information.

### Seller authentication deployment prerequisite
- GitHub Pages and the Railway API are cross-site; do not use GitHub Pages as the seller sign-in origin.
- The existing Railway website and API hosts are different origins under the Railway site and can use same-site cookies without a custom domain.
- The API must return an exact allowlisted `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`; seller browser requests must use `credentials: "include"`.
- Keep the session cookie host-only, Secure, HttpOnly and `SameSite=Lax`; never add a broad Domain attribute or switch blindly to `SameSite=None`.
- Confirm the Railway website serves the marketplace frontend, then test sign-in, refresh, sign-out and seller ownership checks on Android Chrome before enabling seller registration.
- Do not purchase a paid custom domain without the founder's approval. Keep seller authentication disabled until the session architecture is tested.

### Admin and trust
- Private moderation queue.
- Approve, reject, suspend, and request corrections.
- Audit changes to ownership, status, and public business details.
- Prevent duplicate, deceptive, impersonating, or fraudulent listings.
- Do not label a business as verified until the verification method has actually been completed.

## Revenue sequence

1. **Free discovery launch:** establish a useful, trustworthy catalogue and measure genuine customer searches and seller interest.
2. **Paid enhanced listings:** offer optional upgrades only after businesses understand the price, duration, renewal terms, and what visibility is or is not guaranteed.
3. **Promoted placement and advertising:** clearly label paid placement; never disguise an ad as an organic result.
4. **Business subscriptions:** add optional tools such as listing analytics, multiple locations, and richer business profiles after demand is demonstrated.
5. **Referral partnerships:** use transparent tracking and written commercial terms; do not claim a referral generated money until the partner confirms it.
6. **Direct digital services:** add only products/services TRAPA can reliably deliver and support.

The first monetization experiment should be a simple paid enhanced business listing, not a complicated multi-tier subscription system. Do not collect money before provider eligibility, pricing, refunds, tax obligations, and payout access are confirmed.

## Founder Dashboard

The dashboard is private to the founder and must show only provider-backed financial information:
- Total confirmed receipts.
- Receipts today and this month.
- Fees, refunds, reversals, and chargebacks.
- Net settled revenue.
- Provider-confirmed available payout balance.
- Transaction references and notification history.

Pending, estimated, settled, and withdrawable funds must remain separate. The dashboard is a reporting view, not a bank account or a place where TRAPA holds money. Never create balances manually or present test values as earnings.

## Technical delivery order

### Stage 1 — align and inspect
- Correct the repository's product description and roadmap.
- Inventory the existing website, API, database, authentication, and dashboard.
- Keep legacy problem-solving routes out of new product work.
- Identify which existing account and moderation foundations can safely be reused.

### Stage 2 — listing data foundation
- Design an additive PostgreSQL migration for business profiles, listing status, categories, public contact links, moderation metadata, and search indexes.
- Keep migrations unapplied until reviewed, backed up, and explicitly approved.
- Add schema tests and test fixtures; never use fabricated records as live listings.

### Stage 3 — secure seller workflow
- Integrate verified seller accounts.
- Resolve the same-site session-cookie architecture and choose a verified email-delivery provider before enabling passwordless sign-in.
- Add create/edit/submit listing APIs with ownership checks, validation, rate limits, and audit records.
- Add private moderation APIs before allowing public publication.
- Test that sellers cannot edit or access another seller's listings.

### Stage 4 — public discovery
- Add read-only public search and listing detail endpoints.
- Enforce publication and moderation status server-side.
- Add safe URL validation and output encoding.
- Build mobile-first search and listing pages.
- Test pagination, query limits, spam resistance, and empty results.

### Stage 5 — first paid listing
- Confirm a payment provider that supports the founder's legal status, country, currencies, and payout method.
- Define one transparent paid listing offer and cancellation/refund terms.
- Implement hosted checkout, signed webhooks, idempotent event handling, entitlement checks, and provider reconciliation.
- Test in sandbox before any live payment.
- Obtain explicit founder approval before enabling live checkout or recurring billing.

### Stage 6 — notifications and expansion
- Send founder alerts only from verified payment/refund/payout events.
- Add business analytics and subscriptions only when customer demand justifies them.
- Expand countries and currencies only after listing moderation, privacy, support, payment, and legal requirements are understood.

## Release gates

A stage is not complete merely because code exists. It must pass automated tests, security review, and a real end-to-end test in the intended environment.

Do not:
- Apply database migrations without explicit approval.
- Deploy a production release without explicit approval.
- Connect live payment credentials or incur a paid service without explicit approval.
- Publish sample listings as if they are real businesses.
- Promise traffic, customer numbers, or revenue.

## Current verified status

As checked on 28 December 2026:
- The existing public website and Railway API are online.
- PostgreSQL is connected to the Railway API.
- The private founder dashboard foundation exists, but real earnings and payment figures are not connected.
- The global business listing schema and additive migration are committed on the development branch; the migration has not been applied.
- Seller-owned draft creation, editing, submission, and public published-listing search foundations are committed.
- Seller listing records now support up to 30 typed product/service/keyword search terms; public search matches those terms as well as business names and descriptions. An additive migration and CI schema contract test were added. This remains development-branch code only.
- Public active-category API, starter category seed data, and a category dropdown fed by the API are committed on the development branch. Seller draft creation and editing now require a matching active category; seller input cannot create or reactivate categories.
- Automated GitHub Actions validation passed for the approved-category seller draft rule (run 52144312444). A follow-up regression test also covers the active-category requirement on draft updates; its CI run is queued (run 52244709844).
- Automated GitHub Actions validation passed for the category-list API, starter category seed, frontend dropdown, and frontend response-safety regression test (run 52101834489).
- The marketplace release is not deployed. Seller registration and publishing are not active.
- Payments, subscriptions, advertising, and real founder earnings are not connected.

The next implementation task is to resolve the seller session architecture and select a verified email-delivery mechanism without enabling it prematurely. Then finish the seller-facing listing editor and moderation workflow. Keep database migrations unapplied and production unchanged until explicit approval.
