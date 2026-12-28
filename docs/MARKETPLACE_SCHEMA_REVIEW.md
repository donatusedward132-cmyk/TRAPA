# Marketplace schema review

Status: **code drafted on a feature branch; not tested or deployed**.

Branch: `feat/global-marketplace-schema`

## What this change adds

The additive migration `worker/migrations/003_global_business_marketplace.sql` defines:

- Global business categories with optional parent categories.
- Business profiles owned by an existing TRAPA user, with country, city, category, public contact details, and moderation/verification states.
- Product/service entries attached to a business, with optional displayed price and ISO currency.
- Search vectors and indexes for business and product discovery.
- Moderation event history and user-submitted listing reports.

No sample businesses or products are inserted. The schema does not activate seller sign-up, public search, checkout, subscriptions, or advertising by itself.

## Required application work after schema approval

1. Confirm the live API is using the intended Railway PostgreSQL service and confirm the migration baseline.
2. Test this migration and the existing migrations in order against a disposable PostgreSQL 18 database.
3. Add schema tests for ownership, duplicate slugs, invalid country/currency/URLs, search indexes, and status transitions.
4. Implement seller authentication and authorization before any create/edit API. A seller must never read or modify another seller's private drafts.
5. Implement moderation endpoints and make public reads return only approved, published businesses.
6. Add bounded, paginated public search and listing detail routes; validate outbound URLs and encode all rendered content.
7. Build the mobile-first marketplace pages and verify them in a separate Railway sandbox.
8. Only after those checks, request approval for a production backup, migration, and deployment.

## Safety and scope

- This migration is not applied automatically and must not be run against production without explicit approval.
- Do not treat a listing as verified until an actual verification process has completed.
- Product prices are optional display information, not a payment instruction or checkout entitlement.
- Customer-to-seller transactions remain outside TRAPA's first discovery release.
- No payment provider, paid listing checkout, or founder earnings ledger is introduced by this change.
- Existing problem-solving functionality is legacy and is not part of this commercial marketplace work.

## Validation still outstanding

This branch has not yet passed PostgreSQL execution tests, application tests, security review, or an end-to-end marketplace test. It is not ready to merge or deploy.
