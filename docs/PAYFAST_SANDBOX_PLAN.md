# PayFast sandbox evaluation plan for TRAPA

## Decision status

PayFast is the first South African payment provider candidate to evaluate because TRAPA is currently being developed from South Africa. This is a sandbox-only evaluation plan, not approval to activate live payments or a final provider selection.

A PayFast sandbox can exercise checkout and Instant Transaction Notification (ITN) handling without moving real money. Use a separately created sandbox merchant account and sandbox credentials only.

## Important payout constraint

PayFast states that a South African bank account is required for payouts. Its merchant terms also require a South African regulated bank account unless an overseas settlement account is agreed in writing. Therefore TRAPA must not accept live payments until the founder has a verified eligible payout account and PayFast has approved the merchant account.

Official references:
- Sandbox and integration documentation: https://developers.payfast.co.za/docs
- ITN verification: https://developers.payfast.co.za/docs/itn-instant-transaction-notification/
- PayFast payout FAQ: https://payfast.io/faq/merchant-faqs/
- PayFast bank-account requirement: https://support.payfast.help/portal/en/kb/articles/i-m-not-from-south-africa-can-i-receive-payments-using-payfast-20-9-2022
- PayFast merchant terms: https://payfast.io/legal/general-terms-conditions/

## Sandbox-only environment design

Use separate variables, all optional and disabled by default:
- TRAPA_PAYMENTS_MODE = disabled | payfast_sandbox
- PAYFAST_SANDBOX_MERCHANT_ID
- PAYFAST_SANDBOX_MERCHANT_KEY
- PAYFAST_SANDBOX_PASSPHRASE

Never reuse live credentials in sandbox, never put secrets in browser code, source control, chat, logs, or screenshots. Do not add live credential variables or a live-mode switch in this phase.

Sandbox checkout must use https://sandbox.payfast.co.za/eng/process.
The ITN server-confirmation request must use https://sandbox.payfast.co.za/eng/query/validate.

## Pending-order safety

Before a checkout form can be generated, trusted server code must select a product
from a reviewed server-side catalogue and create a pending order with a random,
opaque merchant reference, immutable integer-cent price snapshot, currency,
provider account reference, and short expiry. The browser must never choose or
submit the authoritative price. The ITN must match the exact pending order
reference, provider account, currency, and amount. A pending order can produce
at most one payment transaction; expired, cancelled, already-paid, unknown, or
mismatched orders are rejected. Store no buyer email or other customer details
in the founder earnings ledger.

No product prices or subscription tiers have been approved yet, so checkout
creation remains disabled until that catalogue is explicitly decided.

## ITN acceptance requirements

Do not record a payment as received merely because the browser returns to a success page. The server must accept an ITN only after all applicable checks pass:

1. Parse a bounded application/x-www-form-urlencoded request and reject malformed or oversized payloads.
2. Verify the PayFast signature using the documented parameter ordering and the sandbox passphrase; compare signatures safely.
3. Confirm the merchant ID matches the configured sandbox merchant.
4. Confirm the notification is from PayFast's documented source and perform PayFast's server-side ITN validation request over HTTPS with certificate verification enabled.
5. Match the notification's payment reference to a TRAPA-created pending order and compare the expected amount and currency (ZAR) with the provider notification.
6. Accept only the expected successful status (COMPLETE); never treat cancelled, failed, duplicate, mismatched, or unverified notifications as revenue.
7. Enforce idempotency using the provider transaction identifier and the existing unique ledger constraints.
8. Store only the minimum payment facts needed for accounting. Do not persist buyer email, card data, raw credentials, or full unredacted webhook bodies.
9. Acknowledge a valid, durably recorded notification with HTTP 200. Return a retryable failure if durable storage fails; never acknowledge before the database commit.

## Ledger and dashboard rules

- Keep migration 003 unapplied until a separately approved, backed-up database change.
- Record money as integer minor units (cents), not floating-point values.
- Keep refunds, fees, reversals, disputes, and payouts as separate adjustments/events; do not count them as new sales.
- Display total received and date-based totals only from verified successful payment records.
- Display available to withdraw only from a recent provider-confirmed available-balance snapshot, not from the sum of sales.
- Until a verified provider integration and payout account exist, the dashboard must continue to say payments are not connected and label R0.00 as placeholders.
- Keep live checkout, live webhooks, recurring billing, and payouts disabled.

## Explicit approval gates

Before sandbox implementation, the founder must create or authorize a PayFast sandbox account and provide sandbox credentials directly through Railway's secure variable interface. ChatGPT must not ask for credentials in chat and cannot read secret values back.

Before any production/live work, obtain separate explicit approval after:
- merchant verification is complete;
- a payout bank account in the merchant's name is verified and accepted by PayFast;
- webhook verification tests pass;
- backup and migration review are complete;
- live payment and payout behavior is reviewed and explicitly approved.

This document does not authorize any production changes.
