# TRAPA Business Store Builder — Product Specification

**Status:** Approved product direction; development prototype only.  
**Repository branch:** `feature/business-store-builder`  
**Live status:** Not deployed. No customers, orders, checkout, or payments are being accepted.

## Product goal

Help a small business establish a simple, mobile-friendly online storefront so customers can discover products and submit order enquiries.

## Initial customer

A small business owner who sells physical products or offers a service and needs a simple online presence that works well on a phone.

## Proposed first-release scope

1. Public storefront with business identity, contact details and product categories.
2. Product catalogue with images, names, descriptions and prices.
3. Mobile-first product browsing and search/filter basics.
4. Order enquiry flow that captures only the information needed to respond.
5. Business-owner editing workflow for catalogue and basic store information.
6. Clear privacy notice, consent and data-retention rules.
7. Basic operational view for the business owner: enquiries received and their status.

## Explicitly out of scope for the first release

- Marketplace with many sellers.
- Delivery fleet or logistics tracking.
- Inventory accounting, tax filing or financial advice.
- Automated AI product descriptions without review.
- Holding customer funds or storing card details.
- Recurring billing until a provider and subscription terms are approved.
- Public launch before security, privacy and payment tests pass.

## Commercial decisions still open

- Package limits and pricing.
- Whether setup is a one-time fee, monthly subscription, or both.
- Hosting/domain arrangement and who owns the domain.
- Support/maintenance terms.
- Payment provider and eligible payout arrangement.
- Refund, cancellation and service-level terms.

Do not publish invented prices or promise delivery times before these decisions are made.

## Build and release gates

### Gate 1 — Product prototype
- Sales page and local-only request summary.
- No server submission, accounts or payments.
- Usability and accessibility review.

### Gate 2 — Working storefront
- Storefront template and secure catalogue storage.
- Owner authentication and authorisation.
- Server-side validation, rate limiting and audit events.
- Order enquiry capture, spam protection and privacy controls.
- Automated tests and manual mobile testing.

### Gate 3 — Payments
- Select a provider compatible with the merchant's legal status and verified payout account.
- Use provider test mode first.
- Verify signed webhooks, idempotency, refunds, failed payments and reconciliation.
- Never store raw card data.
- Live payments require explicit owner approval.

### Gate 4 — Controlled launch
- Explicit approval before production migration, merge or deployment.
- Backups and rollback plan.
- Privacy notice, terms, support contact and customer-facing status information.
- Verify a real end-to-end customer journey before advertising the service as available.

## Security and data principles

- Collect the minimum business and customer information needed.
- Never put API keys, provider secrets or passwords in frontend code or source control.
- Do not send customer information to external services without a clear purpose and disclosure.
- Restrict each business owner to their own store and orders.
- Keep production data unchanged during prototype work.

## Success measures

- A business owner can set up and edit a catalogue without developer help.
- A customer can browse on a phone and submit an enquiry reliably.
- Store owners can see and respond to enquiries.
- Payment records reconcile with provider records before any revenue is reported.
- Support and operating costs are understood before scaling.
