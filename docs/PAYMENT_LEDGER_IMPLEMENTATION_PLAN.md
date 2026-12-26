# Private Founder Payment Ledger and Alerts

Status: planning document only. This is not a payment integration, database migration, deployment, or claim of revenue.

## Goal

Give the founder a private, accurate view of real TRAPA payments and alerts, while the regulated payment provider or bank holds and settles the funds. The Founder Dashboard is a display and record-keeping layer; it is not a wallet, bank account, or custodian.

## Non-negotiable rules

- Never display test transactions, sample amounts, or fabricated balances as real earnings.
- A checkout success page or browser redirect is not proof of payment. Only a verified provider event or authenticated provider API response can mark a payment confirmed.
- Verify webhook signatures using the provider's documented method before accepting events.
- Store provider event IDs and enforce idempotency so retries cannot double-count a payment.
- Keep an append-only record of provider events and ledger entries; corrections are new reversing/adjustment entries, not silent edits.
- Keep pending, confirmed, available, held/reserved, refunded, disputed, and paid-out amounts distinct.
- Store currency on every transaction. Never combine USD, EUR, GBP, and ZAR into one total without an explicitly sourced exchange-rate conversion.
- Expose founder financial data only after server-side founder authentication and authorization. Never put owner earnings or private owner details in public pages or seller APIs.
- Do not store card numbers, CVV, provider passwords, API secrets, or payout credentials in the TRAPA ledger.
- Do not enable live checkout or payout actions until provider onboarding, legal eligibility, settlement terms, payout destination, and webhook verification are confirmed.

## Provider-neutral records (design proposal)

### payment_events

- id: internal unique ID
- provider: provider identifier
- provider_event_id: unique event ID from provider
- event_type: provider event type
- received_at: server timestamp
- signature_verified: boolean
- payload_digest: hash of the received payload (avoid retaining unnecessary personal data)
- processing_status: received / processed / rejected / failed
- processing_error: safe diagnostic text, never secrets

Unique constraint: (provider, provider_event_id).

### payment_transactions

- id: internal unique ID
- provider: provider identifier
- provider_payment_id: provider's payment/charge ID
- order_reference: TRAPA order or listing reference
- amount_minor: integer amount in the currency's smallest unit
- currency: ISO currency code
- status: pending / confirmed / held / available / refunded / disputed / failed
- provider_created_at, confirmed_at, updated_at
- fee_amount_minor, net_amount_minor when supplied by provider
- refund_amount_minor when applicable
- metadata: minimal non-sensitive structured data

Unique constraint: (provider, provider_payment_id).

### ledger_entries

- id: internal unique ID
- transaction_id: related transaction where applicable
- entry_type: payment / fee / refund / dispute / reserve / release / payout / adjustment
- amount_minor: signed integer
- currency: ISO currency code
- effective_at: provider-reported or server timestamp
- source_event_id: verified event or reconciliation reference
- created_at: server timestamp

Ledger entries are append-only. Totals are derived from entries and reconciled against provider reports; they are not editable dashboard fields.

### founder_notifications

- id: internal unique ID
- event_key: unique idempotency key
- category: payment_received / payment_pending / payout_update / refund_or_dispute / action_required
- title and message: concise, non-sensitive text
- transaction_id: optional related transaction
- created_at, read_at, delivery_status

Notification creation must happen only after the corresponding event is verified and processed. Notification delivery failure must not change the payment record.

## Founder Dashboard

Private sections:
1. Confirmed received totals, grouped by currency.
2. Pending and held/reserved totals, grouped by currency.
3. Provider-reported available balance, grouped by currency and timestamped with last sync.
4. Fees, refunds, disputes, and completed payouts.
5. Paginated transaction history.
6. Private notification list.

Show a clear "not connected" state until a real provider is configured. Show "last synced" time and source for provider balances. Do not label ledger totals as withdrawable cash unless the provider explicitly reports them as available.

## Notification delivery

- In-dashboard notification is the baseline.
- Email or push notification can be added after a delivery channel is chosen and secured.
- Alerts must not include full customer payment details or sensitive owner data.
- Alert on verified payment confirmation, payout status changes, refunds/disputes, and action required.
- Deduplicate alerts using event_key.

## Reconciliation and security

- Verify provider webhook signatures and timestamp/replay protections.
- Process events transactionally; record event and ledger changes atomically.
- Reconcile transactions and balances against provider API/report data on a schedule.
- Log access to founder endpoints; apply rate limits, session expiry, secure cookies, CSRF protection for state-changing requests, and least-privilege database access.
- Never return private payment data from public listing, seller, or customer endpoints.

## Required decision before live integration

Select a provider only after confirming in writing or current official documentation:
- It accepts the founder's current country and legal/business status.
- Required identity/business verification and payout account requirements.
- Whether it can retain funds for the intended period, including inactivity, reserve, expiry, and account-closure rules.
- Whether it supports the intended payout destination in Nigeria and the relevant currencies.
- Settlement timing, fees, FX conversion, refunds, disputes, and withdrawal limits.
- Webhook and balance API availability.

The founder has indicated there is currently no working bank account and prefers an eWallet if possible. This must be checked against provider eligibility before selecting a provider. Do not assume that a South African provider can hold funds until a planned 2028 trip or transfer them to a Nigerian account.

## Release gates

1. Review this design against the existing Worker, Railway adapter, and PostgreSQL schema.
2. Implement and test ledger/event handling on the feature branch only.
3. Add authenticated founder read-only endpoints and in-dashboard notifications.
4. Add provider-specific webhook/API adapter only after provider and payout requirements are verified.
5. Test with provider test mode, clearly labelled as test data and isolated from real totals.
6. Complete security review and reconciliation tests.
7. Ask the founder for explicit approval before merging to main, applying production migrations, enabling live checkout, or deploying.
