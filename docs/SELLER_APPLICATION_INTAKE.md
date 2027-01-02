# Seller application intake — release checklist

The commercial marketplace branch now contains a seller application preview form and a private API intake path.

## Data and workflow
- Public route: `POST /api/seller-applications`.
- The route validates business name, email, two-letter country code, city, category, optional HTTP(S) website, description and explicit consent.
- Applications are stored in `trapa_seller_applications` with status `pending_review`.
- An application is a private lead, not a published business or a paid subscription.
- Public marketplace search continues to return only approved/published business listings; applications are never included in search.

## Required before opening applications
1. Review `worker/migrations/004_seller_applications.sql` and its disposable-database test.
2. Back up and apply migration 004 only after separate release approval. Do not apply it automatically.
3. Confirm the production database connection and request-rate protection.
4. Set `TRAPA_SELLER_APPLICATIONS_ENABLED=true` only after the migration and privacy/retention process are approved.
5. Add a private founder review queue before treating submissions as ready for publication.

The flag defaults to off. The API returns 503 while it is off or storage is unavailable. No seller applications are accepted by this branch until the release steps are completed.
