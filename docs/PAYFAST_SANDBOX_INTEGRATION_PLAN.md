# PayFast integration plan — sandbox first

Status: **partial code groundwork only; no payment integration**. The isolated signature helper and an inactive payment-ledger migration are implemented in the draft branch. The migration has not been applied, and neither is connected to checkout, ITN routes, a live transaction repository, a merchant account, or live Railway services. No payments can be accepted.

## Non-negotiable safety rules

- Start in PayFast sandbox mode with sandbox merchant credentials only.
- Never put merchant credentials, passphrases, signatures, or payment tokens in browser code, Git, logs, chat, or dashboard HTML.
- Do not mark an order or subscription as paid from the browser return/thank-you redirect.
- Only a verified server-to-server Instant Transaction Notification (ITN) may change a payment to confirmed.
- Process notifications idempotently: repeated delivery of the same PayFast payment ID must not create duplicate revenue.
- Check the merchant ID, signature, source/verification response, payment status, currency and expected amount against a server-created pending order.
- Record gross amount, provider fee, net amount, provider payment ID, status, timestamps and a safe reference. Do not store card data.
- Keep payment acceptance disabled unless every required secret and database migration is present and validated.
- Live mode requires the owner's explicit approval after sandbox testing and merchant/payout eligibility checks.

## Proposed server configuration

Add these only to the API service's private Railway variables when an owner-operated sandbox setup is ready:

- `PAYFAST_MODE=sandbox`
- `PAYFAST_MERCHANT_ID`
- `PAYFAST_MERCHANT_KEY`
- `PAYFAST_PASSPHRASE`

Use separate sandbox and live values. Do not add credentials until the integration code and tests are reviewed. The current repository and Railway configuration have not been verified to contain these PayFast settings.

## Proposed API flow

1. An authenticated/authorised checkout flow creates a pending order on the server with a server-generated reference, expected ZAR amount, product/plan and expiry.
2. The server creates the PayFast payment form fields and signature using the official PayFast signing rules. The browser receives only the fields needed to submit the payment form.
3. The customer completes payment on PayFast. The browser return URL displays a pending/processing message only; it does not grant paid access.
4. PayFast sends an ITN to a dedicated API endpoint.
5. The endpoint validates the ITN signature, expected merchant identity, source/verification response, payment status, amount and order reference. Invalid or mismatched notifications are rejected and logged without secrets.
6. A database transaction records the provider event idempotently and changes the order to paid only after all checks pass.
7. The founder money dashboard reads reconciled provider transactions from the database. It must distinguish gross received, fees, net received, refunds/reversals and provider-confirmed withdrawable funds. Never calculate an available payout balance from pending or unverified events.

## Database and reconciliation requirements

The draft branch now contains `worker/payfast-itn-validation.js` and `worker/payfast-itn-validation.test.js`. These isolated primitives parse ordered ITN form fields, reject duplicates and a signature that is not the final field, verify the notification signature, check published IPv4 sender ranges, parse amounts into integer cents, and compare merchant/order/amount values. They deliberately return `canMarkPaid: false`: no route may mark an order paid until a trusted source-IP check and PayFast's remote `/eng/query/validate` request both pass. The helper is not connected to a route or database repository.

The draft branch also contains `worker/payfast-itn-server-confirmation.js` and focused tests. It reconstructs the ordered ITN parameter string without the signature field, preserving blank fields and PayFast/PHP URL-encoding semantics, then posts that string to PayFast's sandbox validation endpoint by default (live endpoint only when explicitly selected). It requires an HTTP success and an exact `VALID` response, bounds the response, rejects redirects, and fails closed on timeouts/network errors. The ITN signature verification uses the same ordered, blank-preserving parameter string before adding the passphrase. This helper is also not connected to a route. Railway's public HTTP edge states that it overwrites `X-Real-IP` and `X-Forwarded-For`; `X-Real-IP` is the platform-provided client address for public-edge traffic. The edge does not sanitize requests over `*.railway.internal`, and Railway does not provide a signed ingress header or a way for the app to prove a request came through the public edge. The API therefore uses `X-Real-IP` first for rate limiting, with `CF-Connecting-IP` retained as a fallback for Cloudflare Workers. The Railway adapter no longer fabricates `CF-Connecting-IP` from `X-Forwarded-For`. For a payment ITN source-IP check, the API environment must contain only trusted workloads and no alternate ingress path, or a separate trusted ingress boundary must be introduced; until that is established, source-IP validation remains a release blocker. GitHub Actions validation run #600 completed successfully on code-and-test commit `5403f88`. The current branch head adds a documentation-only update after that validated commit; no payment code changed in that later commit. This is automated code validation only, not a live PayFast sandbox transaction or a Railway deployment.

The draft branch now contains `worker/migrations/003_payfast_payment_ledger.sql`. It defines pending orders, payment attempts and verified provider events; uses integer cents, ZAR-only currency checks, constrained statuses, unique references/fingerprints, restrictive foreign keys and no raw payload/card-data storage. A static schema-contract test is included. This migration is not automatically applied and has not been tested against a live PostgreSQL instance. A full status-transition audit log, refund/chargeback reconciliation and database-backed payment repository are still required before launch.

The dashboard should show only the founder's own money summary: total received, received today, this month and provider-confirmed available-to-withdraw amount. It must not expose customer subscription-management controls or pretend TRAPA itself holds funds. If payout availability cannot be fetched reliably, display “not available from provider” rather than inventing a balance.

## Required tests before any live payment

- Valid sandbox payment and valid ITN.
- Invalid signature, wrong merchant ID, wrong amount, wrong currency and unknown reference.
- Pending, failed, cancelled, refunded and reversed payment states.
- Duplicate ITN delivery and out-of-order notifications.
- ITN verification endpoint timeout or non-success response.
- Expired pending order and replay attempts.
- Database failure/rollback and safe retry.
- No credentials or sensitive payment data in logs, browser responses or repository.
- Founder dashboard access denied to unauthorised users and no fabricated balance values.

## Release gates

- [ ] Integration code reviewed and automated tests pass.
- [ ] Database migration tested in staging; production migration requires owner approval.
- [ ] Sandbox checkout and ITN round-trip verified on the deployed staging service.
- [ ] Reconciliation and refunds/cancellations tested.
- [ ] Merchant account and payout method verified directly with PayFast.
- [ ] Owner explicitly approves switching to live mode.
- [ ] Live low-value test and reconciliation completed before public billing.

## Current repository facts

The current `worker/index.js` contains GitHub founder sign-in and placeholder R0.00 money figures. The separate `worker/payfast-signatures.js` module provides custom-form URL encoding, ordered MD5 signature generation and constant-time signature comparison, with focused tests in `worker/payfast-signatures.test.js`. The draft branch also contains an inactive payment-ledger migration and static schema-contract test. None of this is connected to PayFast checkout, ITN handling, a live payment repository, or the founder dashboard. The API returns a not-connected response for founder payment data. No payment credentials are configured and no payments can be accepted.


## Late-payment reconciliation safeguard

A follow-up draft migration, `worker/migrations/004_payfast_manual_review.sql`, adds an explicit `manual_review` order state and a short required reason. This gives the future ITN repository a safe place to retain a verified successful payment that arrives after an order expires or conflicts with a prior event, without falsely marking the order as paid or silently discarding the provider notification. It is not applied to any database. A static regression test is included in CI. This migration is only schema groundwork: there is still no ITN route or transactional payment repository.


## Transactional ledger repository groundwork

Added `worker/payfast-payment-repository.js` and focused tests. The repository requires both local-verification and PayFast-confirmation flags, checks the configured merchant, locks the payment attempt and order in one database transaction, deduplicates event fingerprints, compares integer-cent amounts, and updates the order only after the verified event is persisted. Unknown attempts and amount mismatches are retained in a separate unmatched-event quarantine table; late payments and provider-ID conflicts go to manual review. The repository is not wired to an HTTP route, and the new migrations are not applied. Its verification flags are an internal contract, not proof by themselves: the future ITN route must independently perform every source, signature, merchant, order, amount and PayFast server-confirmation check before calling it.


A further state-safety regression was addressed: if a late cancellation or conflicting provider payment ID arrives after an order was already credited, the repository preserves the existing paid/refunded/reversed order state and flags only the conflicting event for manual review. It must not erase a previously confirmed founder balance. Dedicated tests cover both cases.


## Latest repository collision and migration checks

The repository now checks whether a PayFast provider transaction ID is already attached to a different TRAPA attempt before assigning it. A collision is retained for manual review instead of causing repeated database failures or associating one provider transaction with two orders. The regression test passed in CI run #614.

A dedicated static schema test for migration 005 was added to CI. CI run #615 passed, including the payment-repository tests and all three payment migration contract checks. These remain draft-only code and static tests; no migrations were applied and no live payment endpoint is active.


## PayFast notification handler implementation (draft only)

Added `worker/payfast-itn-handler.js` and wired `POST /api/payfast/itn` into `worker/index.js`. The handler checks the content type and enforces a 12 KB body limit while streaming, even when Content-Length is absent. It accepts only the Railway public-ingress `X-Real-IP` header for source validation; it does not fall back to client-controlled `X-Forwarded-For`. It requires sandbox/live mode and all merchant settings to be present, checks the ITN signature, merchant ID, attempt reference, expected gross amount and fee/net reconciliation, asks PayFast's server validation endpoint for an exact `VALID`, then calls the transactional repository. The repository re-locks and rechecks the order before applying any state transition. The handler returns a generic response and never logs or returns secrets or raw notification data.

A read-only preflight lookup was added to obtain the expected amount before remote confirmation. It performs no writes; the transactional repository remains the final authority. Tests cover successful flow, invalid signatures, untrusted source IP, wrong amounts, unavailable PayFast confirmation, missing settings, unknown references, wrong content type, declared and streamed body limits, and preflight lookup safety.

CI run #626 passed the full workflow on commit `5b27b143678ad98b07720ddcf5c9dfff163a93c8`, including handler syntax/tests, repository tests, and all payment migration contract checks.

This is still **not deployable payment acceptance**: no pending-order/checkout creation flow exists, no customer-authorised server-side pricing exists, no migrations have been applied, no PayFast merchant credentials are configured, and no end-to-end sandbox transaction has been performed. The API environment's public-ingress trust boundary must be rechecked before deployment. Do not merge or deploy this draft as a payment-ready feature.
