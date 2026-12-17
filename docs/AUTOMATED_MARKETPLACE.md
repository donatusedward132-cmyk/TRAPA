# TRAPA automated service marketplace

## Product rule

TRAPA is a business-services marketplace. Customers describe a task, TRAPA selects a suitable service workflow, approved AI tools or contracted providers perform the work, TRAPA checks the result and delivers it, and the payment ledger records the actual settlement and each allocation.

The founder should not need to operate routine requests day to day. The founder dashboard is a read-only money view. Human approval is reserved for exceptional disputes, refunds above policy limits, new provider/partner contracts, identity checks, merchant verification, payout-account changes and withdrawals.

## First launch product

The initial customer-facing product is one focused offer: an AI-assisted business growth plan. The website presents a free strategy preview; it does not currently accept payment or create a paid order. The wider directory, multi-industry listing and general business-application intake have been removed from the launch page to reduce scope. The next build stage is a fixed-scope paid plan, service-order creation, provider checkout, verified payment webhook, fulfilment/delivery and founder-ledger allocation. Do not mark the product revenue-ready until each stage is implemented and tested end to end.

## Customer journey

1. Customer chooses a published TRAPA service and describes the desired outcome.
2. TRAPA validates the request, checks policy and scope, and returns a fixed price or a quote.
3. The customer accepts the terms and pays through the configured payment provider.
4. A signed, verified payment webhook changes the order to paid. Browser redirects alone never prove payment.
5. TRAPA queues the job and selects one appropriate configured provider based on capability, cost, latency and availability. Do not fan out to every AI provider by default.
6. TRAPA validates output against the service specification, retries within a capped budget, or escalates exceptions.
7. TRAPA delivers the result and records the provider cost, payment fees, partner allocations and TRAPA's retained share.
8. Refunds, chargebacks and payout states update the ledger from verified provider events.
9. The founder dashboard reads only settled, verified financial records. Withdrawable balance is shown only when the payment provider confirms it.

## Founder notifications

The founder dashboard must be paired with opt-in notifications so the owner can check the dashboard without monitoring TRAPA throughout the day.

- Provide browser push notifications on the installed TRAPA website/PWA, with a clear permission prompt initiated by the founder. The current public PWA is hosted on GitHub Pages while the private founder dashboard is served from Railway; browser push subscriptions are origin-bound. Before enabling push, choose and implement one consistent founder-notification origin (for example, host the private founder app and its service worker together on Railway, or move the founder experience behind the PWA origin with a secure auth handoff). Do not try to register the GitHub Pages service worker from the Railway dashboard.
- Notify the founder when a customer payment is verified and settled, when a service order is completed, when a refund/chargeback occurs, and when an issue requires founder approval.
- Money alerts must show the currency and distinguish gross payment, TRAPA retained share, provider fees and any pending/unsettled amount. Never describe a pending payment as earnings or an available withdrawal.
- Every financial alert links directly to the private Founder Dashboard; authentication remains required.
- Provide notification preferences for important payment alerts and operational alerts, plus a test-notification action. The current development branch now includes an authenticated in-dashboard notification feed, unread count, mark-as-read action and founder-triggered test alert endpoint. These require migration 003 to be reviewed and applied before they can work against the database; browser push, automatic event enqueueing for real payments/orders, and email fallback are still unimplemented.
- Push delivery requires a server-side Web Push implementation, VAPID public/private keys stored only as server secrets, authenticated subscription registration/removal, and a notification queue/outbox. Never place VAPID private keys in website code.
- Send alerts only after the corresponding event is verified and committed to the database. Use idempotent event IDs to avoid duplicate alerts.
- If push permission is denied or push delivery fails, show unread alerts inside the authenticated dashboard. Email can be added as a fallback only after a verified founder email and mail provider are configured.
- Do not expose customer private information, payment credentials, full customer messages or sensitive order details in lock-screen notifications.

## Money and provider rules

- Customer payments are revenue only after provider verification and settlement.
- AI API providers are suppliers; API access is a cost, not a referral partnership or revenue share.
- Referral partners and marketplace service providers receive a share only under documented, accepted terms.
- Store all amounts in currency minor units and retain provider event IDs for idempotency.
- Do not store card numbers, CVVs, payment credentials or API secrets in the application database or repository.
- Do not make payouts automatically until the recipient, contract, balance, verification and payout status are confirmed.
- Never fabricate customers, completed jobs, payments, earnings or partnerships.

## Payment provider evaluation

Paystack is the leading candidate to evaluate for TRAPA's marketplace model because its South African documentation describes splitting one customer payment between the platform's main account and one or more partner subaccounts. Each subaccount requires verified settlement-bank details. Paystack's South African onboarding also requires matching owner identity and bank evidence; a sole proprietor needs a personal or business bank account and proof of address. This makes it unsuitable for live payouts until the founder has an eligible verified payout account and Paystack approves the merchant.

Official references:
- https://paystack.com/docs/v2/za/payments/split-payments
- https://paystack.com/docs/v2/za/payments/split-payments/multi-split
- https://support.paystack.com/en/articles/2124418

Yoco is a secondary option for straightforward South African checkout and payouts, but it does not replace the marketplace split-settlement evaluation. Its onboarding also requires identity and bank-account verification:
- https://www.yoco.com/za/online-payments/
- https://support.yoco.help/en/articles/508599-completing-your-yoco-profile-sole-proprietor

No provider is connected or approved by this document. Do not create merchant accounts, accept provider terms, configure live keys, or enable live payments without the founder's explicit action.

## Current implementation boundary

Implemented on the development branch:
- Focused business-growth-plan homepage and preview; general business directory and application intake removed from the launch page.
- Rate-limited AI business-strategy preview using an available configured provider.
- Private founder-only verified-revenue ledger read endpoint.
- Paid service-order and fulfilment-event database schema foundation.

Not implemented yet:
- Fixed price for the full growth plan, customer order creation and checkout.
- Paystack/Yoco merchant account, checkout session and signed webhook.
- Real provider settlement reconciliation and split payouts.
- Automatic fulfilment queue, quality policy, refunds and exception escalation.
- Confirmed available balance and withdrawal integration.
- Founder push subscription registration, secure server-side push delivery, in-dashboard unread alerts and email fallback. A founder-specific subscription table has been added separately from the existing customer-account push table; the two authentication models must not be mixed.

The development branch is not production. Do not describe these unfinished capabilities as live.
