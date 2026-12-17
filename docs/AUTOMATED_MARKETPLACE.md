# TRAPA automated service marketplace

## Product rule

TRAPA is a business-services marketplace. Customers describe a task, TRAPA selects a suitable service workflow, approved AI tools or contracted providers perform the work, TRAPA checks the result and delivers it, and the payment ledger records the actual settlement and each allocation.

The founder should not need to operate routine requests day to day. The founder dashboard is a read-only money view. Human approval is reserved for exceptional disputes, refunds above policy limits, new provider/partner contracts, identity checks, merchant verification, payout-account changes and withdrawals.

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
- Business-only homepage direction and business application intake.
- Rate-limited AI business-strategy preview using an available configured provider.
- Private founder-only verified-revenue ledger read endpoint.
- Paid service-order and fulfilment-event database schema foundation.

Not implemented yet:
- Price catalogue and customer order creation.
- Paystack/Yoco merchant account, checkout session and signed webhook.
- Real provider settlement reconciliation and split payouts.
- Automatic fulfilment queue, quality policy, refunds and exception escalation.
- Confirmed available balance and withdrawal integration.

The development branch is not production. Do not describe these unfinished capabilities as live.
