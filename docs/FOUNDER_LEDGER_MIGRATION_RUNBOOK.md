# Founder earnings ledger migration runbook

## Current status

The founder earnings ledger schema is prepared in
`worker/migrations/003_founder_payment_ledger.sql`. It is not applied to
Railway, and the application startup path does not run SQL migrations.

This file is an operator checklist, not authorization to change production.
Do not run the migration until a payment provider has been selected and the
database change has been separately approved.

## Scope

Migration 003 creates only the payment-event, payment-transaction,
payment-adjustment, and provider-balance-snapshot tables. It does not depend
on the user-account or push-subscription tables from migrations 001 and 002.
Do not run 001 or 002 as part of this payment-ledger change.

## Required preflight

1. Confirm the target is the intended Railway production Postgres service and
   record the project, environment, and database service identifiers.
2. Confirm the current database backup is complete and restorable. A backup
   that has not been tested is not sufficient.
3. Inspect the database for existing objects named
   `trapa_payment_orders`, `trapa_payment_events`, `trapa_payment_transactions`,
   `trapa_payment_adjustments`, and `trapa_provider_balance_snapshots`. If any already exist, stop and
   investigate; do not assume they match this migration.
4. Review the exact migration file from the approved commit and verify its
   checksum against the reviewed copy.
5. Confirm that no application deployment or other migration is modifying
   the same database during the change window.

## Controlled application

When separately approved, apply only
`worker/migrations/003_founder_payment_ledger.sql` using an authenticated
PostgreSQL administration session and a reviewed SQL client. The file wraps
its DDL in a transaction. Execute the complete file as one unit; if any
statement fails, ensure the transaction is rolled back.

Do not put `DATABASE_URL` in chat, source control, command history, logs, or
screenshots. Do not add a migration-on-startup hook or a production Railway
environment variable to trigger this change.

## Post-application verification

1. Confirm all five expected tables and their indexes exist.
2. Confirm the provider-event uniqueness constraint and foreign keys exist.
3. Confirm no payment rows were fabricated; the new tables should be empty.
4. Record the migration commit, checksum, operator, timestamp, backup
   reference, and verification outcome in the deployment/change record.
5. Leave live checkout and payouts disabled. This schema alone cannot receive
   money, confirm a provider balance, or authorize a withdrawal.

## Stop conditions

Stop without making changes if the backup is missing, the target database is
uncertain, any expected table already exists unexpectedly, the migration
checksum differs, or the operator cannot verify rollback behavior.
