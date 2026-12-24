# Seller account release blockers

Status: engineering findings for the development branch. This document does not activate accounts or change production.

## 1. Cross-origin session cookie deployment

The account API currently issues a host-only `__Host-trapa_session` cookie from the Railway API origin. The customer marketplace is currently hosted on GitHub Pages. A browser page on the GitHub Pages origin cannot read the API host-only cookie, and the worker's CORS response does not currently include `Access-Control-Allow-Credentials: true`. The current API allow-list alone does not make cross-origin cookie authentication work.

Before seller sign-in can be enabled end-to-end:
- Choose and verify a same-site hosting arrangement for the customer marketplace and API (prefer a controlled TRAPA domain with the API on a same-site subdomain), or implement another reviewed authentication architecture.
- If cross-origin requests remain, return credentialed CORS headers only for the exact allow-listed origins, add `credentials: "include"` to the browser requests, and verify cookie SameSite/Secure behavior on real Android Chrome. Do not use wildcard origins.
- Keep the session cookie HttpOnly, Secure, host-only, and server-validated. Do not move session tokens into localStorage or expose them to page JavaScript.
- Add browser-level tests for sign-in, account lookup, seller profile creation, logout, and cross-origin rejection.

## 2. Email link scanners and one-time verification

The current `GET /api/account/verify?token=...` endpoint consumes the one-time challenge and creates a session immediately. Some email security scanners automatically open links, which could consume a link before its owner taps it.

Before enabling email sign-in:
- Change the email link's GET destination to a confirmation page that does not consume the token.
- Consume the token only after an explicit user-initiated POST from that page.
- Keep the token short-lived, one-time, hashed at rest, excluded from logs/referrers, and rate-limited.
- Add tests proving a GET preview does not consume the challenge and only the explicit confirmation POST creates a session.

## Release rule

Email sign-in and seller publishing remain disabled until both blockers are resolved, automated tests pass, and the complete flow is tested on a real device in the intended hosting arrangement. No production migration, provider activation, live payment, or release is authorized by this document.
