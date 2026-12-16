# PayFast ITN source-verification review

Status: implementation gate; no payment route is enabled.

## Finding

The Railway Node adapter now removes any incoming `CF-Connecting-IP` value and only maps a single syntactically valid `X-Real-IP` address into that internal header. It does not fall back to `X-Forwarded-For`. The Worker uses this internal value for rate-limit metadata.

This is not the right trust signal for the Railway public HTTP edge. Railway staff responses in its support forum state that the public edge overwrites caller-supplied `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, and `X-Forwarded-Host`; for the client address, Railway recommends `X-Real-IP`, not a selected `X-Forwarded-For` hop. The platform also states that private-network requests bypass the edge and can supply their own forwarding headers. There is no signed edge header, mTLS identity, or stable proxy CIDR that lets the application independently prove the request traversed public ingress.

References:
- Railway staff clarification: https://station.railway.com/questions/supported-client-ip-trust-boundary-for-f-0e4c52d9
- Railway staff clarification: https://station.railway.com/questions/trusted-x-real-ip-guarantees-and-private-fde0d3a5
- Railway public networking specifications: https://docs.railway.com/networking/public-networking/specs-and-limits#technical-specifications

## Required before an ITN route can accept payments

1. Completed in the adapter: use only a single valid `X-Real-IP`; clear caller-supplied `CF-Connecting-IP`; never fall back to `X-Forwarded-For`.
2. Completed with unit tests for IPv4, IPv6, missing/malformed values, duplicate/array values, caller-supplied `CF-Connecting-IP`, and attacker-supplied `X-Forwarded-For`. CI runs these tests.
3. Explicitly keep the backend environment as a trust boundary: every workload able to reach the service over Railway private networking must be trusted. Do not add untrusted services or TCP proxy paths to this environment without revisiting the design.
4. Completed as a pure helper: compare the verified public-edge IPv4 address against PayFast's five published ITN source ranges, with boundary and fail-closed tests. The helper does not perform runtime DNS lookups. Before production, re-check PayFast's current documentation and decide how to operationally refresh any DNS-published sender addresses; do not silently broaden the allowlist at request time.
5. Keep PayFast's signature check, expected merchant/account check, pending-order and exact-amount check, and PayFast server-side `VALID` confirmation as independent required checks.
6. Only persist the payment inside an idempotent database transaction after every check succeeds; acknowledge the ITN only after the durable commit.

## Current state

- PayFast signature, form parser, order/amount comparison, fixed sandbox server-confirmation, and published source-IP allowlist helpers have automated tests.
- The server-confirmation helper uses only the fixed sandbox URL, refuses redirects, applies a timeout, bounds response bytes, and accepts only the exact `VALID` response.
- The Railway client-IP adapter change and its tests passed GitHub Actions on commit `ad85a0dc313588a09982b591ec3dc9d77f8da2c8`. The PayFast source-IP helper has since been added to CI; its latest result is pending.
- There is no PayFast ITN HTTP route, no checkout creation route, and no live payment configuration.
- The ledger migration remains unapplied.
- Do not merge, deploy, apply the migration, or enable checkout as a result of this review.

## Related adapter concern

The API rate limiter now receives only a syntactically valid `X-Real-IP` value supplied by Railway's public edge, or `unknown` if it is missing or malformed. This remains defense-in-depth metadata, not proof that an ITN came from PayFast. The Railway environment trust boundary still matters because private-network callers can bypass the public edge and provide their own headers.
