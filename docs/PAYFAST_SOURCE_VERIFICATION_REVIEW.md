# PayFast ITN source-verification review

Status: implementation gate; no payment route is enabled.

## Finding

The Railway Node adapter currently reads the first value in the incoming `X-Forwarded-For` header and copies it into `CF-Connecting-IP`. The Worker request handler then treats `CF-Connecting-IP` as the client IP.

That value must not be used as proof that an ITN came from PayFast until the exact Railway proxy trust contract is established. Forwarded headers can contain client-supplied values, and trusting an unverified first entry can allow a caller to spoof the apparent source address.

## Required before an ITN route can accept payments

1. Establish from Railway's current platform documentation or a supported runtime interface which peer address / forwarded-header element is set by Railway's trusted edge and cannot be supplied by the connecting client.
2. Add an adapter-level test for the trusted source-IP extraction, including attacker-supplied `X-Forwarded-For` values and multiple proxy hops.
3. Compare the verified source address against PayFast's currently documented source IPs/domains using a maintained, explicit allowlist strategy. Do not use an untrusted `Referer` header as authentication.
4. Fail closed when the trusted source address is missing, malformed, or not in the allowlist.
5. Keep PayFast's signature check, expected merchant/account check, pending-order and exact-amount check, and PayFast server-side `VALID` confirmation as independent required checks.
6. Only persist the payment inside an idempotent database transaction after every check succeeds; acknowledge the ITN only after the durable commit.

## Current state

- PayFast signature, form parser, order/amount comparison, and fixed sandbox server-confirmation helpers have automated tests.
- The server-confirmation helper uses only the fixed sandbox URL, refuses redirects, applies a timeout, bounds response bytes, and accepts only the exact `VALID` response.
- There is no PayFast ITN HTTP route, no checkout creation route, and no live payment configuration.
- The ledger migration remains unapplied.
- Do not merge, deploy, apply the migration, or enable checkout as a result of this review.

## Related adapter concern

The same forwarded-IP mapping is used by the API's rate limiter. Until the Railway trust contract is confirmed, do not treat the mapped value as a security boundary or as an authoritative visitor identity. Rate limiting remains defense-in-depth only.
