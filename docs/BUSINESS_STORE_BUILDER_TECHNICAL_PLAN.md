# Business Store Builder — Technical Build Plan

**Status:** Design plan for development. Not deployed and not connected to production.

## Proposed architecture

- Public storefront: server-rendered or static-first pages for fast mobile browsing.
- TRAPA API: owns authentication, store configuration, catalogue writes, order-enquiry capture and audit events.
- PostgreSQL: authoritative store, product, customer-enquiry and event records.
- Object storage: product images only, with file-type, size and malware checks.
- Payment adapter: provider-neutral interface; no provider selected or live credentials configured.
- Founder earnings reporting: separate, read-only aggregation of verified provider settlement/transaction records. Customer order value is not automatically TRAPA revenue.

## Proposed data model

### stores
- id (UUID)
- owner_user_id (foreign key to authenticated user)
- slug (unique, normalised)
- display_name
- description
- contact_preferences (validated JSON)
- status (draft, published, suspended)
- created_at, updated_at

### products
- id (UUID)
- store_id (foreign key)
- name, description
- price_minor (integer; never floating-point money)
- currency (ISO currency code)
- image_key (object-storage key, optional)
- availability_status
- created_at, updated_at

### enquiries
- id (UUID)
- store_id (foreign key)
- reference (unguessable public reference)
- customer_name (optional)
- customer_contact (only when needed to reply)
- message
- status (new, in_progress, closed, spam)
- created_at

### enquiry_items
- enquiry_id
- product_id (nullable snapshot reference)
- product_name_snapshot
- unit_price_minor_snapshot
- quantity

### audit_events
- id, actor_user_id, store_id, event_type, safe_metadata, created_at
- Do not place passwords, secrets, full payment credentials or unnecessary customer details in metadata.

## API outline

### Implemented in this development branch (not deployed)
- `GET /api/public/stores/:slug` — read-only published storefront and active catalogue endpoint; returns no private image-storage keys.
- Store repository module — parameterised store creation/listing, owner-scoped store updates, product creation/listing, public catalogue lookup, and transactional enquiry-record creation functions.
- Authenticated owner API routes — create/list stores, update an owned store, create/list products for an owned store, and list enquiries for an owned store through `GET /api/business/stores/:storeId/enquiries`. The enquiry inbox query joins item snapshots and scopes records by both store ID and authenticated owner ID. The account screen now provides a per-store private inbox action that fetches up to 200 owner-scoped enquiries and renders references, dates, status, customer contact/message and item snapshots using DOM text nodes only. Enquiry status/update actions are not implemented. Every route resolves the account from the hashed server-side session cookie; owner IDs are never accepted from request bodies. State-changing calls require an approved Origin.
- Automated tests cover owner scoping, session enforcement, input validation, transactional enquiry snapshots, published-only catalogue visibility, and missing-database behavior.

### Implemented but gated pending configuration
- `POST /api/account/sign-in` — validates email, applies separate IP and email rate limits, creates a one-time hashed challenge and delegates email delivery to the private `TRAPA_EMAIL_DELIVERY` service binding. The raw challenge is only sent to that binding and is never returned to the browser.
- `GET /api/account/verify?token=...` — consumes a one-time challenge, creates a hashed server-side session and issues a Secure, HttpOnly session cookie.
- `POST /api/account/sign-out` — revokes the active session and expires the cookie.
- These routes fail closed until PostgreSQL, the rate limiter, the private email-delivery service binding and an exact HTTPS `TRAPA_PUBLIC_API_ORIGIN` matching the Worker host are configured. The configured API origin is used to construct email links; request Host data is not trusted. No email provider is selected or connected. A customer-facing account and store-management screen now exists at `business-store-builder/account.html`. It supports email-link requests, listing owned stores, creating draft stores, adding products and publishing a store through the owner routes. A read-only public catalogue page now exists at `business-store-builder/store.html`; published stores link to this page. Both pages have a blank API-origin setting in the committed preview and do not send requests until a trusted HTTPS API origin is configured. The public page only reads published catalogue data; enquiry submission and checkout remain disabled. End-to-end cookie behaviour is still unverified.
- Owner routes require the session created by the account flow and remain unusable until the account migration is applied through a separately approved process.

### Customer enquiry release specification (design only)

The enquiry repository function exists in the branch, but there is no public enquiry submission route or customer-facing submission form. Keep both disabled until every item below is implemented and tested:

1. **Clear customer notice:** Before submission, show the store identity, what information is collected, why the merchant receives it, how the customer can request deletion, and a link to TRAPA's published privacy notice. Do not pre-check consent. Collect only the contact detail needed for the merchant's chosen reply method; make the customer's name optional unless operationally necessary.
2. **Purpose limitation:** Use contact details only to answer that enquiry and fulfil the customer's explicit request. Do not add customers to marketing lists or share their details with other merchants. Do not expose enquiries, contact details or public references through the public catalogue endpoint.
3. **Server-side validation:** Accept JSON only; enforce a small streamed request-body limit, strict field lengths, bounded item count and quantities, active products belonging to the same published store, and server-side price snapshots. Reject unknown or malformed fields. Never trust client-supplied prices, store ownership or status.
4. **Abuse protection:** Require a trusted Origin for browser submissions; apply configurable limits by IP and store, plus a privacy-conscious per-contact limit where appropriate. Add a honeypot and minimum-submission-time check, reject obvious automation, and provide a safe generic response. Keep thresholds configurable and monitor false positives; do not rely on a CAPTCHA as the only control.
5. **Atomicity and idempotency:** Save the enquiry and item snapshots in one transaction. Add a submission idempotency mechanism so retries do not create duplicate enquiries. Return an unguessable reference, but do not treat that reference as authorization to read or modify the enquiry.
6. **Merchant access:** Add authenticated, owner-scoped enquiry listing/detail/status routes. Enforce store ownership in every query. Never return enquiries for another merchant, and never place customer contact details in public API responses, analytics, or routine logs.
7. **Retention and deletion:** Before accepting live customer data, publish a retention period based on the actual service purpose and applicable legal review. Implement deletion/retention jobs and a customer request path; remove or anonymise data when no longer needed, subject to any documented legal retention requirement. No retention period is selected or active in this prototype.
8. **Operational controls:** Add rate-limit, cross-tenant, malformed-input, replay, duplicate-submit, honeypot, deletion and log-redaction tests. Provide a merchant abuse-reporting/suspension path and an operator response process before launch.
9. **Notifications:** If merchant email notifications are added, send only the minimum necessary notice through a private delivery service; do not include sensitive message contents or customer contact details in subject lines or logs. Email provider configuration remains a separate gate.

Release gate: privacy notice, retention/deletion implementation, owner-only enquiry access, abuse controls, and regression tests must all be reviewed before any public POST route is added or activated.

### Still gated / not yet exposed
- Public enquiry POST is not enabled. It requires a published privacy notice, retention/deletion process, abuse controls, and explicit feature activation.
- Payment checkout and webhooks are not implemented.
- Product image upload is not yet implemented. The owner-facing account/store-management screen exists but remains gated on email delivery, database migration, trusted API-origin configuration and browser cookie testing.

### Current route paths
- `GET /api/business/stores` — list only stores owned by the authenticated user.
- `POST /api/business/stores` — create a draft store.
- `PATCH /api/business/stores/:storeId` — update an owned store.
- `GET /api/business/stores/:storeId/products` — list products for an owned store.
- `POST /api/business/stores/:storeId/products` — add a product to an owned store.
- `GET /api/public/stores/:slug` — return published store details and active products only.

## Security requirements

1. Every owner route verifies the authenticated user owns the referenced store; never trust a client-supplied owner ID.
2. Use parameterised database queries and schema validation on every request.
3. Apply per-IP and per-store rate limits to public enquiry routes; add a honeypot or equivalent bot check.
4. Restrict allowed request origins and use secure session cookies with CSRF protection where applicable.
5. Enforce input length, content type, quantity and integer money bounds.
6. Product image uploads use allow-listed image formats, strict size limits, random object keys and no executable content.
7. Avoid exposing customer contact details in public catalogue responses or logs.
8. Define retention and deletion processes before accepting real customer data.
9. Add tests for cross-tenant access, unauthorised edits, spam, malformed inputs, rate limits and data leakage.
10. Keep payment provider secrets server-side; verify webhook signatures and idempotency before recording any payment event.

## Payment and revenue separation

- Store checkout is not in the prototype.
- Payment processing must be a separate integration after a provider is selected and merchant eligibility/payout setup is verified.
- Record provider transaction IDs, status, currency, gross amount, fees, refunds and settlement references.
- Never count customer order totals as TRAPA income.
- TRAPA's own service fees/subscriptions must be represented separately from money collected by a merchant for their goods.
- Founder dashboard displays only verified TRAPA revenue/settlements, with reconciliation against provider records.

## Migration and deployment policy

- Develop migrations against an isolated development database first.
- Review migration SQL, backup/restore and rollback plan before any production change.
- No production migration, live credential configuration, merge or deployment is authorised by this product-direction approval alone.
