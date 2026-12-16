# PayFast ITN source-verification review

Status: implementation gate; no payment route is enabled.

## Finding

The Railway Node adapter currently reads the first value in the incoming `X-Forwarded-For` header and copies it into `CF-Connecting-IP`. The Worker request handler then treats `CF-Connecting-IP` as the client IP.

This is not the right trust signal for the Railway public HTTP edge. Railway staff responses in its support forum state that the public edge overwrites caller-supplied `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, and `X-Forwarded-Host`; for the client address, Railway recommends `X-Real-IP`, not a selected `X-Forwarded-For` hop. The platform also states that private-network requests bypass the edge and can supply their own forwarding headers. There is no signed edge header, mTLS identity, or stable proxy CIDR that lets the application independently prove the request traversed public ingress.

References:
- Railway staff clarification: https://station.railway.com/questions/supported-client-ip-trust-boundary-for-f-0e4c52d9
- Railway staff clarification: https://station.railway.com/questions/trusted-x-real-ip-guarantees-and-private-fde0d3a5
- Railway public networking specifications: https://docs.railway.com/networking/public-networking/specs-and-limits#technical-specifications

## Required before an ITN route can accept payments

1. Replace the adapter's current `X-Forwarded-For`-first mapping with strict validation of Railway's edge-provided `X-Real-IP` value. Do not fall back to `X-Forwarded-For` or a client-supplied `CF-Connecting-IP`.
2. Add adapter-level tests for IPv4, IPv6, missing/malformed values, duplicate/array values, and attacker-supplied `X-Forwarded-For` values. The test must prove the untrusted header is ignored.
3. Explicitly keep the backend environment as a trust boundary: every workload able to reach the service over Railway private networking must be trusted. Do not add untrusted services or TCP proxy paths to this environment without revisiting the design.
4. Compare the verified public-edge client address against PayFast's currently documented source IPs/domains using a maintained, explicit allowlist strategy. Fail closed when the address is missing, malformed, or not allowed.
5. Keep PayFast's signature check, expected merchant/account check, pending-order and exact-amount check, and PayFast server-side `VALID` confirmation as independent required checks.
6. Only persist the payment inside an idempotent database transaction after every check succeeds; acknowledge the ITN only after the durable commit.

## Current state

- PayFast signature, form parser, order/amount comparison, and fixed sandbox server-confirmation helpers have automated tests.
- The server-confirmation helper uses only the fixed sandbox URL, refuses redirects, applies a timeout, bounds response bytes, and accepts only the exact `VALID` response.
- The latest PR validation run passed all 20 named checks, including the PayFast security tests.
- There is no PayFast ITN HTTP route, no checkout creation route, and no live payment configuration.
- The ledger migration remains unapplied.
- Do not merge, deploy, apply the migration, or enable checkout as a result of this review.

## Related adapter concern

The same forwarded-IP mapping is used for the API rate limiter. Until the adapter is changed to use validated `X-Real-IP` and the environment trust boundary is maintained, treat the mapped value as defense-in-depth metadata only, not as an authoritative identity or payment-source proof.
