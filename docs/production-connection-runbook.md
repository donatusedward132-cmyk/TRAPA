# TRAPA production connection runbook

This runbook is for the owner and release operator. It does not contain credentials and does not authorize a production change.

## Current production facts checked on 2026-12-19

- Railway API service: `trapa-api`.
- Railway API domain: `https://trapa-api-production.up.railway.app`.
- API deployment currently runs branch `main`, commit `46d6149ef4d68b38a9345ba87749e98933e95c6c`.
- PostgreSQL is online, but its application-table list is empty.
- PostgreSQL point-in-time recovery is off and no backup schedule is configured.
- The current Railway API service does not yet have the payment, email, object-storage, or public API URL variables listed below.
- Do not run migrations or deploy the development branch until the owner has approved the exact release and a database recovery plan is in place.

## Required Railway API variables

### Existing authentication and database configuration

These names are already present in the live service. Never overwrite working values merely to follow this list:

- `DATABASE_URL`
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `TRAPA_FOUNDER_GITHUB_LOGIN`
- `TRAPA_SESSION_SECRET`

### Payment configuration

- `PAYSTACK_SECRET_KEY` — secret key from the owner's Paystack account. Store only in Railway's secret-variable field; never paste into chat, source code, GitHub issues, or commits.
- `TRAPA_STARTER_KIT_PRICE_CENTS` — integer price in the smallest currency unit expected by the checkout implementation. The owner must approve the actual customer-facing price and currency before setting it. Do not guess a price.

### Customer email and digital delivery

- `RESEND_API_KEY` — secret API key from the owner's Resend account.
- `TRAPA_EMAIL_FROM` — sender address verified with the email provider.
- `TRAPA_PUBLIC_API_URL` — public HTTPS API base URL, currently `https://trapa-api-production.up.railway.app`.

### Private product storage

- `TRAPA_PRODUCTS_S3_ENDPOINT`
- `TRAPA_PRODUCTS_S3_BUCKET`
- `TRAPA_PRODUCTS_S3_REGION`
- `TRAPA_PRODUCTS_S3_ACCESS_KEY_ID`
- `TRAPA_PRODUCTS_S3_SECRET_ACCESS_KEY` — secret; never disclose or commit it.
- `TRAPA_STARTER_KIT_OBJECT_KEY` — private object key for the actual approved product archive.

The storage bucket must be private. Product downloads must go through the authenticated, expiring, one-time TRAPA download flow; do not publish a public bucket URL.

## Safe release order

1. Review and approve the complete pull-request dependency chain. All current development pull requests are drafts and unmerged.
2. Confirm the final source branch includes the payment-environment forwarding and explicit migration runner.
3. Configure provider accounts and owner-approved values in Railway without sharing secret values in chat.
4. Enable and verify a database backup/recovery option before any schema change.
5. Review the migration SQL and run the explicit migration command only after separate owner approval.
6. Deploy the approved source branch and verify the Railway health endpoint.
7. Verify founder-only GitHub OAuth and the private revenue endpoint.
8. Run a Paystack test-mode payment, verify the signed webhook and platform revenue ledger, and verify private email/download delivery.
9. Only after test evidence is satisfactory should the owner separately approve live payments and a customer announcement.

## Stop conditions

- No owner-approved price or currency.
- Missing/invalid provider credentials.
- Missing private storage bucket or verified email sender.
- No database recovery plan.
- Migration failure, missing schema, invalid webhook signature, or mismatch between provider settlement and the platform revenue ledger.
- Founder authentication or private dashboard access not verified.

Never display a guessed withdrawable balance. Until a payout account is connected and provider settlement is confirmed, report withdrawals as unavailable.
