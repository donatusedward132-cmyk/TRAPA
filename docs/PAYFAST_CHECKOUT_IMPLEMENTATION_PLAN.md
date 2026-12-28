# PayFast checkout implementation contract

## Status

Planning only. This document does not enable checkout, create orders, change prices, apply migrations, or accept payments. The existing ITN handler remains draft code on this branch.

## Blocking decisions and existing gaps

- TRAPA has account-security and account-repository primitives for one-time email challenges, hashed opaque sessions and project ownership, with automated tests. However, these helpers are not wired into customer-facing sign-in/session routes or a complete email-delivery flow in `worker/index.js`; therefore TRAPA does not yet have a usable customer-account system. The early-access email form is not an account system and must never be treated as proof of customer identity.
- No approved subscription products, prices, billing intervals, cancellation terms, or refund policy are recorded in the repository. Do not invent prices or accept an amount supplied by the browser.
- No subscription lifecycle is implemented. A single successful PayFast ITN must not silently create indefinite subscription entitlement.
- PayFast ITN `amount_net` is a transaction-level amount. It is not proof of the merchant's current available payout balance. Do not derive an "available to withdraw" balance from the ITN ledger.

## Required sequence before checkout code is enabled

1. Define customer identity and session handling. Require an authenticated customer for paid checkout; protect order creation against CSRF, cross-origin requests, replay, and abuse. Do not reuse founder GitHub OAuth as customer authentication.
2. Obtain owner approval for the exact server-owned product catalog: product code, ZAR price in integer cents, billing interval, entitlement, trial rules (if any), cancellation and refund terms. No client-supplied price, currency, interval, or entitlement is authoritative.
3. Create a pending order and PayFast attempt in one database transaction. Enforce a unique idempotency key scoped to the authenticated customer. Repeated requests with the same key return the same order; they must not create duplicate charges.
4. Generate the PayFast checkout fields on the server from the approved catalog and stored order. Sign the exact provider-required ordered fields using the configured secret. Never expose merchant keys or passphrases to the browser, URL, logs, or API response.
5. Redirect the customer to the correct sandbox checkout host while sandbox mode is active. The browser return/cancel page is informational only; it cannot mark an order paid or grant access.
6. Grant paid entitlement only after the existing ITN handler has passed source, signature, merchant, order, amount, provider-confirmation and transactional persistence checks. Entitlement grant must be idempotent and tied to the exact paid order.
7. Add explicit subscription lifecycle handling only after the provider's recurring-payment contract is confirmed: initial activation, renewal, failed renewal, cancellation, expiry, refunds, chargebacks/reversals and duplicate/out-of-order notifications. Preserve audit history and never erase an already-confirmed financial event.
8. Run migrations and the full checkout/ITN round trip in an isolated staging database and PayFast sandbox. Verify duplicate callbacks, retries, expired orders, cancellation, mismatched amount, provider downtime and database failure before any production rollout.

## Founder money dashboard rules

- Show only transactions supported by verified, persisted provider events.
- Distinguish gross customer payments, provider fees and net transaction amounts.
- Do not label ledger net amounts as cash received into a bank account.
- Do not display an available-to-withdraw amount unless it comes from an authoritative provider balance/payout source or a documented, reconciled settlement process.
- Never show fabricated balances. Keep the founder dashboard private and limited to the founder's own money summary; do not add subscriber lists or customer subscription-management controls.

## Release gates

- Approved product catalog and customer terms.
- Customer authentication and checkout authorization reviewed.
- Database migrations tested against a disposable PostgreSQL instance and staging backup/restore procedure.
- PayFast sandbox checkout-to-ITN end-to-end proof on Railway.
- Reconciliation, refunds, cancellations and subscription renewal tests.
- Railway public-ingress trust boundary rechecked; no untrusted private workload may reach the ITN handler.
- Explicit owner approval before merge/deploy, and separate explicit approval before enabling live mode.
