# TRAPA digital-product delivery plan

Status: design only. No bucket has been created, no migration has been applied, and no customer email or download has been sent.

## Security requirements

- The public GitHub Pages preview files are not paid-product assets. Never use a public GitHub Pages URL as the paid download.
- Keep the paid ZIP in a private S3-compatible object-storage bucket.
- The API must never return the bucket endpoint, access key, secret key, or permanent object URL to a customer.
- Only an order whose Paystack payment was independently verified and recorded as paid may receive a download.
- Generate a cryptographically random download token; store only its SHA-256 hash in Postgres.
- Make download links short-lived, single-use (or tightly capped), and rate-limited. Do not log tokens or include them in analytics.
- Stream the private object through the API after token validation, with attachment disposition, no-store caching, nosniff, and a safe fixed filename.
- A failed email send must not mark delivery as sent. Retrying email must not create another payment or ledger entry.

## Intended Railway storage

Use a private Railway S3-compatible bucket in the same project/environment as the TRAPA API. The API should consume bucket connection details through Railway reference variables, not copied credentials:

- `TRAPA_PRODUCTS_S3_ENDPOINT`
- `TRAPA_PRODUCTS_S3_BUCKET`
- `TRAPA_PRODUCTS_S3_REGION`
- `TRAPA_PRODUCTS_S3_ACCESS_KEY_ID`
- `TRAPA_PRODUCTS_S3_SECRET_ACCESS_KEY`
- `TRAPA_STARTER_KIT_OBJECT_KEY`

The values above are proposed application variable names only. They are not configured. Keep the bucket private; do not enable public access.

## Intended customer flow

1. Paystack checkout creates a pending order at a server-configured price.
2. The webhook independently verifies the transaction and atomically records the TRAPA platform revenue and paid order.
3. The customer enters the same email address and payment reference on the return page to request delivery.
4. The API checks the paid order, creates a short-lived token hash, and sends an email through Resend with a one-time HTTPS download link.
5. The download endpoint checks token hash, expiry, remaining-use limit, and paid/refunded status before streaming the private object.
6. The token is consumed atomically. Duplicate or expired use is rejected.
7. Refund/reversal events revoke outstanding tokens and mark the order appropriately; the platform ledger must also receive an auditable reversal entry rather than silently deleting history.

## Work still required before a real sale

- Select and approve the product's final contents and price.
- Build and review the actual paid ZIP; the current CSV preview is not the finished paid product.
- Get explicit approval before creating the private Railway bucket.
- Implement and test the download-token and email-delivery schema, API routes, and resend-safe delivery flow.
- Add refund/reversal accounting and download revocation.
- Configure Resend sender/domain and Paystack credentials securely in Railway.
- Apply database migrations only after backup and explicit approval.
- Test checkout, webhook retries, duplicate email requests, token expiry, single-use behavior, refund behavior, and Android downloads in a non-production test.
- Obtain explicit approval before merge or production deployment.

## Launch gate

Until every required check above is complete, the product page must continue to say that the complete kit is in development and not for sale. Checkout must remain disabled unless a final price and credentials are deliberately configured.
