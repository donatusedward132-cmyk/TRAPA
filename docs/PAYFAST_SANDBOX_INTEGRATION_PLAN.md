# PayFast integration plan — sandbox first

Status: **draft implementation only; no payment acceptance is enabled**. The draft branch contains an ITN handler, a transactional payment repository, signature/server-confirmation helpers, and inactive database migrations. The handler is wired to `POST /api/payfast/itn` in draft source, but the branch has not been deployed, migrations have not been applied, no merchant credentials are configured, and no end-to-end sandbox transaction has been completed. Checkout/order creation and customer authentication are not implemented.

## Non-negotiable safety rules

- Start in PayFast sandbox mode with sandbox merchant credentials only.
- Never put merchant credentials, passphrases, signatures, payment tokens, or bank details in browser code, Git, logs, or chat.
- Never grant paid access from a browser return/thank-you redirect.
- Only a locally verified and PayFast server-confirmed ITN matched to a server-created pending order may change an order to paid.
- Process notifications idempotently and preserve previously confirmed paid/refunded/reversed states when late conflicting events arrive.
- Compare merchant, reference, ZAR amount, fees/net, payment status, and provider identifiers against server-owned records.
- Keep payment acceptance disabled unless every required secret, migration, trust boundary, and test is verified.
- Live mode requires explicit owner approval after sandbox testing and merchant/payout eligibility checks.

## Draft API and notification flow

1. A future authenticated checkout flow must create a pending order on the server using a server-generated reference, server-owned plan/price, expected ZAR amount, and expiry.
2. The server will create the PayFast payment form fields and signature. The browser must not choose the amount or plan price.
3. The customer completes payment on PayFast. Browser return pages must remain informational and must not grant paid access.
4. PayFast sends an ITN to `POST /api/payfast/itn`.
5. The draft handler enforces form-urlencoded content and a streaming 12 KB limit; accepts only Railway public-ingress `X-Real-IP` for sender validation; checks local signature, merchant, attempt reference, expected amount, fee/net reconciliation and status; then requires PayFast's remote validation endpoint to return exact `VALID`.
6. Only after these checks does the handler call the transactional repository. The repository locks and rechecks the order/attempt, deduplicates event fingerprints, protects provider payment ID uniqueness, and persists verified events before changing order state.
7. The founder dashboard must later read reconciled provider transactions, distinguishing gross received, fees, net received, refunds/reversals, and provider-confirmed withdrawable funds. It must never invent a balance.

## Implemented draft components

- `worker/payfast-signatures.js` and tests: ordered PayFast signature generation/verification and PHP-style URL encoding.
- `worker/payfast-itn-validation.js` and tests: ordered ITN parsing, duplicate-field rejection, signature validation, source-range checks, amount parsing and order comparisons. It deliberately does not independently credit an order.
- `worker/payfast-itn-server-confirmation.js` and tests: sends ordered ITN fields without the signature to PayFast's validation endpoint; requires HTTP success and exact `VALID`; rejects redirects and fails closed on errors/timeouts.
- `worker/payfast-payment-repository.js` and tests: transactional locking, idempotency, amount/merchant checks, global provider-ID collision handling, manual review and preservation of already credited states.
- `worker/payfast-itn-handler.js` and tests: draft `POST /api/payfast/itn` handler. `worker/index.js` routes that path to the handler.
- `worker/migrations/003_payfast_payment_ledger.sql`, `004_payfast_manual_review.sql`, and `005_payfast_event_reconciliation.sql`: inactive schema groundwork and static migration contract tests. None have been applied to any database.

The handler currently requires `PAYFAST_MODE`, `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE`, and a database pool. These settings are not confirmed configured in Railway. Keep all credentials in Railway's private variable interface only; never send them through chat or commit them.

## Railway source-IP trust boundary

The handler trusts `X-Real-IP` only for requests arriving through Railway's public HTTP edge. Railway's public edge overwrites forwarding headers, but requests over `*.railway.internal` bypass that edge and can spoof them. Before deploying this handler, verify that the API environment contains only trusted workloads and has no untrusted private ingress path, or introduce a separately trusted ingress boundary. This is a release blocker until explicitly verified. Do not rely on `X-Forwarded-For` as a substitute.

## Remaining implementation work

- Build authenticated customer accounts or another robust customer-authorization mechanism.
- Create a server-owned plan catalog and approved ZAR prices; no price tiers have been approved yet.
- Implement idempotent pending-order creation and PayFast checkout form generation/signing.
- Add safe browser return/status pages that never grant access by themselves.
- Complete subscription lifecycle handling, renewal, cancellation, refund/reversal and reconciliation policies.
- Build founder-only money endpoints backed by verified ledger records; keep customer subscription controls and customer lists out of the founder dashboard.
- Test all migrations against a temporary/staging PostgreSQL instance before any production migration.
- Recheck Railway ingress trust and service inventory before deploying.
- Run a full deployed sandbox checkout-to-ITN round trip and verify PayFast merchant/payout eligibility before asking for live-mode approval.

## Required tests and release gates

- Valid sandbox checkout and valid ITN end-to-end.
- Invalid signature, wrong merchant, wrong reference, wrong amount/currency, unknown attempt and untrusted source.
- Duplicate delivery, replay, out-of-order events, late cancellation and provider-ID collision.
- Pending, failed, cancelled, expired, refunded and reversed states.
- PayFast validation timeout/non-VALID response, database failure/rollback and safe retry.
- No credentials or raw payment/card data in logs, browser responses or repository.
- Founder dashboard rejects unauthorised users and shows only verified provider data.
- Staging migration test and security review before deployment.
- Owner approval before production migration or any live payment mode.

## Founder dashboard requirements

The private dashboard should show only the founder's own money summary: total received, received today, this month and provider-confirmed available-to-withdraw amount. Do not show customer subscription-management controls or subscriber lists. If the provider does not supply a verified payout-availability figure, display “not available from provider”. TRAPA is not a wallet and does not itself hold funds. Existing R0.00 values are placeholders, not earnings or a provider balance.

## CI and deployment status

The draft's GitHub Actions workflow run #626 passed the payment handler, repository and migration-contract test suite on its code commit. Run #627 also completed successfully on the subsequent documentation-only commit. These are automated repository checks only; they do not prove a live PayFast transaction, database migration, OAuth flow, merchant account or Railway deployment.

**Current release decision: do not merge or deploy this draft as a payment-ready feature.** No payment credentials are configured, no migrations are applied, no sandbox round-trip has been performed, and no payments can currently be accepted.
