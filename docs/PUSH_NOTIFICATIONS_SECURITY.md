# TRAPA push notification secret storage

This document describes a storage primitive only. It does not enable browser notifications, subscribe anyone, send notifications, or apply a database migration.

## Encryption contract

- Encrypt each Web Push subscription field independently: `endpoint`, `p256dh`, and `auth`.
- Use AES-256-GCM with a fresh 12-byte random nonce per value and a 16-byte authentication tag.
- Store the binary envelope as `nonce || authentication-tag || ciphertext`, matching the minimum and maximum sizes in migration 002.
- Authenticate the account's database ID and field name as additional authenticated data. A value cannot be moved to another account or another subscription column and still decrypt.
- Keep the 32-byte encryption key in a server-side secret named `TRAPA_PUSH_ENCRYPTION_KEY`, encoded as unpadded base64url. Keep a separate 32-byte HMAC key in `TRAPA_PUSH_ENDPOINT_HASH_KEY` for endpoint digests. Never put either key in Git, browser code, a URL, logs, or a message to ChatGPT.
- Do not reuse the session-signing secret, database password, provider API key, or any other key for push encryption.

Generate two independent keys locally with Node.js 22. Run this command twice and store the two outputs separately:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Store the output only in the server's secret manager when the push-notification feature is approved for configuration. The key has not been configured by this change.

## Operational requirements before use

1. Establish an encrypted, access-controlled backup of the key separately from the database backup. Losing the key makes stored subscriptions undecryptable.
2. Define and test key rotation: decrypt with the old key, re-encrypt with the new key, verify counts, then retire the old key only after recovery is tested.
3. Store only a keyed hash of the endpoint for uniqueness/lookups; do not use raw endpoint URLs as database keys or log them.
4. Require a verified, authenticated account and explicit user consent before creating a subscription.
5. Provide an obvious unsubscribe/revoke control and delete or revoke subscriptions when an account is deleted.
6. Never send a notification merely because a device has notifications enabled. Browser permission and TRAPA's own consent are separate requirements.
7. Do not promise rewards or payments for opening notifications. Any future incentive must be funded, disclosed, optional, and implemented through a real payment provider with clear terms.

## Current scope

This change adds AES-GCM encryption/decryption helpers and tests only. It adds no public route, no delivery provider, no browser permission prompt, no push sending, no environment variable, and no production database change. Migration 002 remains unapplied.
