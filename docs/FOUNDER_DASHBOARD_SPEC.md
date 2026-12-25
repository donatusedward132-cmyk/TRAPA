# TRAPA private founder dashboard specification

## Purpose
Provide the founder with a private, accurate view of TRAPA's verified sales and payouts. This is an internal account area, not a public feature and not a wallet or bank account.

## Access and privacy
- Host the dashboard behind the TRAPA API, not as a publicly readable static page on GitHub Pages.
- Require a dedicated founder sign-in with strong authentication and server-side authorization on every dashboard API request.
- Do not create a default password, hard-code credentials, or store passwords/tokens in GitHub.
- Do not expose the founder dashboard link in the public navigation or search metadata.
- Use secure, HttpOnly, SameSite cookies; CSRF protection where cookie-authenticated state changes are used; rate limits; session expiry; and an audit trail.
- Provide a recovery process that does not rely on exposing account secrets to TRAPA staff or ChatGPT.
- Keep the public customer app and private founder area separated by authorization, not merely by a hidden URL.

## Dashboard screens

### Overview
Show the provider-reported amounts with currency and a clear "last synced" timestamp:
- Available for payout
- Pending / processing
- Gross sales to date
- Refunds and chargebacks
- Fees
- Total payouts already completed

Do not add different currencies together as if they were one amount. Show separate currency balances unless a clearly labelled conversion is available with its rate and timestamp.

### Transactions
Show a searchable, paginated ledger:
- Date and time
- Amount and currency
- Payment state (pending, paid, failed, refunded, disputed)
- Provider transaction reference
- Fees and net amount, when supplied by the provider
- Related TRAPA order / entitlement
- Refund or dispute status

### Payouts
Show payout destination as a masked account label only, payout amount/currency, request date, provider reference, and status. Provide a link to the provider's secure dashboard for payout actions. TRAPA should not store bank login details or let a public browser directly initiate a transfer.

### Notifications
Notify the founder by email about verified successful payments, refunds, disputes, payout status changes, and security or verification actions. Email messages must not contain secrets or full financial account numbers.

## Server-side data rules
- A payment is counted only after the provider webhook signature is verified and the provider's payment status is checked server-side.
- Webhook handling must be idempotent: repeated events cannot create duplicate sales or unlock the same order twice.
- Store provider event IDs and transaction references to support reconciliation.
- Reconcile dashboard totals against provider balance/payout APIs; label cached data and last-sync time.
- Treat refunds, disputes, chargebacks, fees, and reversals as separate ledger entries. Never silently overwrite history.
- Keep an append-only audit trail for admin actions and financial state changes.
- Never trust balance values sent by the browser, URL parameters, screenshots, or customer-submitted forms.

## Suggested API shape (after provider and auth are selected)
- `GET /api/founder/summary` — authenticated founder only; provider-sourced balances and timestamp.
- `GET /api/founder/transactions?cursor=...` — authenticated, paginated ledger.
- `GET /api/founder/payouts?cursor=...` — authenticated payout history.
- `GET /api/founder/notifications` — authenticated notification history.
- `POST /api/founder/notifications/test` — optional authenticated email delivery test; no financial action.
These routes are a design proposal, not implemented endpoints. No transfer/withdrawal endpoint should be built until a provider explicitly supports it and the founder completes secure onboarding.

## Money custody and large balances
The dashboard only displays and reconciles information. It does not hold, insure, invest, or protect the funds. The payment provider or regulated bank/custodian controls custody, withdrawal availability, account limits, reserves, fees, inactivity handling, and account protection. Do not promise that a payment processor can retain funds for 10 years or that any particular amount is guaranteed safe. Before accepting payments, check the provider's current terms and suitability for the founder's country, business status, customer countries, currencies, payout account, and expected volume. For very large balances, obtain qualified financial and legal advice and arrange appropriate custody with a regulated institution.

## Build and launch gates
1. Choose and verify a payment provider that supports the founder's actual legal/business status and a payout account in the founder's control.
2. Confirm the provider's custody, settlement, reserve, balance, inactivity, and withdrawal terms in writing.
3. Implement founder authentication and protected server routes.
4. Implement hosted checkout, signed webhooks, idempotency, order entitlements, refunds, and reconciliation.
5. Add the private dashboard screens and provider-backed data.
6. Test successful, failed, duplicate, delayed, refunded, disputed, and reversed payment events in the provider's test environment.
7. Complete a small real-money test only after onboarding and owner approval; confirm the payout reaches the founder's own account.
8. Enable public payments only after all checks pass.

## Display integrity rule
Until a provider-backed summary endpoint exists, the dashboard must not render numeric zeroes as if they were measured balances. It must show an explicit unavailable state for each financial metric (for example, "Not connected") and explain that no verified payment data has been received. A zero balance is valid only when the provider has been queried successfully and has confirmed a zero balance for that currency. Every live metric must include its currency and provider sync time. Failed or stale provider reads must show an unavailable/stale state, never silently fall back to zero.

The dashboard must also keep the founder's private earnings view separate from seller/customer subscriptions and early-access registrations. Subscriber counts are not revenue and must never be included in sales totals.

## Current status
A first private-dashboard foundation is implemented in `worker/index.js` and `worker/railway-server.js`: `/founder`, GitHub OAuth login/callback/logout, signed secure sessions, and protected placeholder API routes. It is fail-closed until the founder creates a GitHub OAuth App and adds its client ID/secret, the founder GitHub login, and a random session secret to Railway's private Variables. Setup instructions are in `docs/FOUNDER_DASHBOARD_SETUP.md`. The signed-in page is only a status shell; payment integration, provider balance sync, transaction ledger, notifications, and withdrawal workflow are not implemented. No real funds are held by TRAPA.
