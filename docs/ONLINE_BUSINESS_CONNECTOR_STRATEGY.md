# TRAPA Online Business Network

## Product vision

TRAPA should become a permission-based operating and growth platform that online businesses can connect to when they choose. It should help them complete useful work and earn TRAPA service revenue. It must not silently connect to accounts, scrape private data, send messages, change listings, spend advertising budgets, or move money.

## Commercial model

TRAPA earns only through clearly disclosed and accepted commercial arrangements:

- Fixed fee for a completed AI business service.
- Monthly fee for an explicitly selected service plan.
- Commission on a transaction only where the merchant and relevant platform/provider contract permit it and the amount is recorded.
- Referral fee only under a documented partner agreement.

A connected business's sales revenue is not TRAPA revenue. The founder ledger must record TRAPA's actual fee or approved commission separately from merchant gross sales, provider fees, refunds, chargebacks, taxes, and any partner allocations. Do not show merchant revenue as money belonging to TRAPA.

## Connection experience

1. A business owner chooses a connector and sees exactly what it enables.
2. TRAPA explains requested permissions, data accessed, actions it may perform, pricing, and how to disconnect.
3. The owner authorizes the connection on the provider's own OAuth/authorization page where available.
4. TRAPA stores revocable tokens encrypted server-side; secrets never go to the browser or logs.
5. Each connector starts read-only where practical. Write actions require a separate explicit approval or narrowly scoped opt-in.
6. The owner can view connection status, last sync, activity history, and revoke access.
7. Failed syncs and expired permissions are reported honestly; they are never represented as completed work.

## Connector roadmap

Build one connector at a time after the first paid TRAPA service is operating and payment accounting is verified.

### Wave 1: Online store platforms
- Shopify
- WooCommerce

Initial use cases: read approved product/catalogue information, identify listing gaps, draft product descriptions and marketing plans. Publishing edits, price changes, refunds, fulfilment, and customer messaging require explicit business-owner authorization.

### Wave 2: Website and business presence
- Wix
- Squarespace
- Google Business Profile, subject to approved API access

Initial use cases: inspect owner-authorized public business details, prepare improvement recommendations, and draft content. Publishing or changing business information requires approval.

### Wave 3: Marketing and customer communications
- Meta business tools
- Google Ads
- Email marketing providers

Initial use cases: draft campaigns, analyze authorized performance data, and recommend improvements. Campaign launch, audience uploads, customer messages, and ad spend always require explicit approval and budget limits.

### Wave 4: Payments, accounting and operations
- Payment providers selected after merchant eligibility and country coverage are verified.
- Accounting, invoicing, booking, and helpdesk systems selected according to customer demand and supported APIs.

Payment provider integrations must distinguish customer checkout, merchant settlement, refunds, chargebacks, platform fees, and TRAPA's own earned revenue. TRAPA must not claim it can withdraw funds until the provider confirms settlement and a verified payout destination is connected.

## Security and reliability requirements

- Use official APIs and provider-approved OAuth or webhook mechanisms; no password collection or browser scraping of private accounts.
- Request minimum scopes and separate read scopes from write scopes.
- Encrypt access and refresh tokens at rest; never log tokens, secrets, payment credentials, or full webhook payloads containing personal data.
- Verify webhook signatures, timestamps, event IDs, and replay protection. Process events idempotently.
- Keep tenant data isolated by business account and enforce authorization on every request.
- Provide disconnect and token-revocation handling, retention limits, audit logs, rate limits, and incident procedures.
- Require human approval for money movement, refunds, ad spend, public publishing, customer outreach, contracts, and other consequential actions.
- Make all automation visible, reversible where possible, and controlled by the business owner.
- Do not promise that every provider, country, device, or account is supported. Connector availability depends on provider APIs, commercial approval, regional eligibility, and customer consent.

## Build order and release gates

1. Finish and validate the first paid AI Business Growth Plan service.
2. Implement a verified payment checkout and signed webhook with idempotent ledger posting.
3. Deliver paid work reliably and reconcile refunds, fees, and TRAPA's retained share.
4. Add a connector framework with tenant isolation, encrypted token storage, permission records, audit logs, and disconnect support.
5. Pilot one read-only store connector with a test business account.
6. Add narrowly scoped write actions only after owner approval, tests, and provider policy review.
7. Expand connector-by-connector based on real customer demand.

## Founder dashboard accounting

The private founder dashboard displays only verified TRAPA business income:
- Gross customer payments received for TRAPA services.
- Provider fees and refunds/chargebacks.
- Approved partner/provider allocations.
- TRAPA retained amount.
- Provider-confirmed settled/withdrawable balance, only when available.

It must never count a connected merchant's gross sales, ad budget, or customer funds as TRAPA earnings. No estimates or invented balances.
