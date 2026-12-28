# Business discovery schema review

This directory contains proposed PostgreSQL migrations for TRAPA's commercial business-discovery product.

## 0001_business_discovery.sql

Adds:
- External-identity seller account records (no passwords or OAuth tokens stored here).
- Hierarchical categories for businesses, products, and services.
- Business profiles with country/city, contact links, listing moderation, and separate verification status.
- Product/service offerings linked to a business, with optional prices and ISO-style currency codes.
- Append-only moderation event records.
- Indexes for owner views and published discovery queries.

## Safety and rollout

- This file is a proposal in source control, not an applied database change.
- Application startup must never execute this migration automatically.
- Before any application: inspect the live schema, take and verify a backup, run the SQL against a disposable PostgreSQL database, and review the resulting constraints and indexes.
- Apply only after explicit founder approval and a documented rollback/recovery plan.
- Public API queries must filter for `listing_status = 'published'` on the server. A client-side filter is not an access-control boundary.
- A listing is not verified merely because it is published. Only set `verification_status = 'verified'` with a real review process and a recorded `verified_at` value.
- Seller authentication and authorization must be implemented separately. Every write must derive the owner from the authenticated server-side identity, never from a client-supplied owner ID.
- Moderation actions should be written in the same database transaction as the status change.

## Review still required

- Confirm the production PostgreSQL version supports `gen_random_uuid()` (PostgreSQL 13+).
- Decide whether the seller identity providers and verification process match TRAPA's launch requirements.
- Validate URL, email, phone, and country-code rules in the API as well as database constraints.
- Add migration execution tooling and integration tests before applying this file.
- Confirm retention, privacy, and deletion rules for seller account and listing data.
