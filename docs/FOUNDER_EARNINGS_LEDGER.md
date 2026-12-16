# TRAPA Founder Earnings Ledger — Implementation Plan

## Current status

The private founder page is deployed, but its four R0.00 figures are placeholders. TRAPA does not currently have a connected payment provider, verified payment webhook, transaction ledger, or payout account. This document is a design plan only; it does not activate payments or represent money as held by TRAPA.

## Required data model

Use PostgreSQL and store monetary amounts as integer minor units (for ZAR, cents), never floating-point values.

### `payment_events`

- `id`: generated primary key
- `provider`: provider identifier
- `provider_event_id`: provider's unique event identifier
- `event_type`: payment, refund, chargeback, payout, or provider balance update
- `received_at`: server receipt timestamp
- `verified_at`: timestamp after successful provider signature and authenticity checks
- `payload_hash`: hash of the raw event for audit/debugging; do not store card data or unnecessary personal data
- Unique constraint on (`provider`, `provider_event_id`) for webhook idempotency

### `payment_transactions`

- `id`: generated primary key
- `provider`: provider identifier
- `provider_transaction_id`: unique provider transaction reference
- `currency`: ISO currency code
- `gross_minor`: verified gross amount in minor units
- `fee_minor`: provider-confirmed fee, nullable until confirmed
- `net_minor`: provider-confirmed net amount, nullable until confirmed
- `status`: pending, paid, failed, refunded, disputed, or reversed
- `paid_at`, `updated_at`: timestamps
- `source_event_id`: reference to the verified event that created/updated the transaction

### `provider_balance_snapshots`

- `provider`, `currency`, `available_minor`, `pending_minor`, `reserved_minor`, `captured_at`
- Store only amounts explicitly returned by the provider's authenticated balance/report API or verified settlement notification.
- A provider's available balance is not automatically the same as TRAPA's bank balance or a guaranteed instant withdrawal.

## Non-negotiable verification rules

1. Never expose a public endpoint that accepts an amount and credits the founder balance.
2. Accept payment events only from the selected provider's documented server-to-server notification mechanism.
3. Verify the provider signature using the raw request body and the provider's exact signing procedure.
4. Also verify provider-required source/IP, merchant identity, transaction reference, currency, expected amount, and final payment status.
5. Record the provider event and transaction in one database transaction. Enforce unique provider event and transaction IDs to make retries harmless.
6. Reconcile webhook records against the provider's authenticated transaction/report API. A browser redirect or success page is never proof of payment.
7. Handle refunds, disputes, reversals, fees, reserves, and payouts as separate ledger events; do not simply add every notification to income.
8. Keep provider secrets server-side in Railway variables. Never put them in the website, logs, GitHub, or this dashboard.
9. The founder dashboard must remain behind the existing authorised GitHub sign-in and show no customer payment details.
10. Until the provider is selected and its verification path is implemented and tested, show R0.00 placeholders with an explicit "Payments not connected" label.

## Dashboard calculations

- **Total received:** sum of verified successful incoming payments, net of completed refunds/reversals according to the chosen accounting definition.
- **Received today / this month:** same verified ledger, grouped using an explicitly selected timezone (South Africa, Africa/Johannesburg).
- **Available to withdraw:** provider-confirmed available balance only. If no authenticated provider balance is available, show "Not available" rather than guessing from total sales.
- **Paid out:** show separately once provider-confirmed payout events exist.

The dashboard must distinguish gross sales, provider fees, refunds/reversals, pending/reserved funds, provider-available balance, and paid-out amounts. It must never imply that TRAPA itself is a bank or stores customer funds.

## Implementation gates

1. Choose a provider that accepts the merchant's legal/business profile and supports the intended country and payout route.
2. Complete provider merchant verification and obtain sandbox credentials without enabling live charges.
3. Implement and test signature verification, idempotency, reconciliation, refunds, and payout status in sandbox.
4. Build dashboard read-only queries over the verified ledger and test zero, duplicate, delayed, failed, refunded, disputed, and paid-out cases.
5. Only after explicit owner approval, configure live credentials and enable live checkout.
6. Do not enable payouts until the provider has verified the owner's eligible payout account.

## Current owner action

None for this design stage. No new Railway variables, API keys, payment account, or bank details are required to review this plan.
