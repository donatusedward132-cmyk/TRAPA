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
- Authenticated owner API routes — create/list stores, update an owned store, and create/list products for an owned store. Every route resolves the account from the hashed server-side session cookie; owner IDs are never accepted from request bodies. State-changing calls require an approved Origin.
- Automated tests cover owner scoping, session enforcement, input validation, transactional enquiry snapshots, published-only catalogue visibility, and missing-database behavior.

### Still gated / not yet exposed
- Customer account sign-in routes are not implemented. Existing account token/session primitives and schema exist, but email delivery is not configured.
- Customer account sign-in routes and email delivery are not implemented. The owner routes fail closed until a verified customer session exists; existing account token/session primitives and schema are ready to be connected once a transactional email provider is selected and configured.
- Public enquiry POST is not enabled. It requires a published privacy notice, retention/deletion process, abuse controls, and explicit feature activation.
- Payment checkout and webhooks are not implemented.



Authenticated owner routes:
- POST /api/stores — create a draft store.
- GET /api/stores/mine — list only stores owned by the authenticated user.
- PATCH /api/stores/:storeId — update an owned store.
- POST /api/stores/:storeId/products — add a product to an owned store.
- PATCH /api/stores/:storeId/products/:productId — edit an owned product.
- DELETE /api/stores/:storeId/products/:productId — archive/remove an owned product.

Public routes:
- GET /api/public/stores/:slug — return published store details and available products only.
- POST /api/public/stores/:slug/enquiries — validate and record a customer enquiry, rate-limited and spam-protected.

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
