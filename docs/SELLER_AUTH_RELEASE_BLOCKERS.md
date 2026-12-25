# Seller account release blockers

Status: engineering findings for the development branch. This document does not activate accounts or change production.

## 1. Cross-origin session cookie deployment — still blocked

The account API issues a host-only `__Host-trapa_session` cookie from the Railway API origin. The customer marketplace is hosted on GitHub Pages. A browser page on the GitHub Pages origin cannot read the API host-only cookie, and the worker intentionally does not return `Access-Control-Allow-Credentials: true`. The current browser marketplace search uses `credentials: "omit"`; seller sign-in is not yet wired into the customer UI.

Before seller sign-in can be enabled end-to-end:
- Choose and verify a same-site hosting arrangement for the customer marketplace and API (prefer a controlled TRAPA domain with the API on a same-site subdomain), or implement another reviewed authentication architecture.
- If cross-origin requests remain, return credentialed CORS headers only for exact allow-listed origins, add `credentials: "include"` to the browser requests, and verify cookie SameSite/Secure behavior on real Android Chrome. Do not use wildcard origins or weaken the HttpOnly, Secure, host-only cookie.
- Do not move session tokens into localStorage or expose them to page JavaScript.
- Add browser-level tests for sign-in, account lookup, seller profile creation, logout, and cross-origin rejection.

A custom-domain purchase or DNS change requires the owner's explicit approval after the price and setup are shown. Do not purchase a domain or change production hosting as part of this development task.

## 2. Email link scanners — GET/POST mitigation implemented; delivery remains gated

The development branch now serves a confirmation page for `GET /api/account/verify?token=...`. GET does not query or consume the challenge and does not create a session. The token is consumed only after the user explicitly submits the confirmation form with POST. Automated tests cover the scanner-safe GET behavior, explicit POST consumption, and rejection of JSON confirmation.

The email sign-in route is still disabled unless the explicit `TRAPA_ACCOUNT_EMAIL_ENABLED=true` flag, Resend API key, sender address, database, and rate limiter are configured. Before enabling delivery:
- Verify the sender/domain with the email provider and confirm the sender identity is controlled by TRAPA.
- Keep the token short-lived, one-time, hashed at rest, excluded from logs/referrers, and rate-limited.
- Test delivery, expiry, replay rejection, failure handling, and the complete flow on a real device.

Do not enable the email flag or add provider secrets to production without the owner's explicit approval.

## 3. Customer-facing seller journey — not integrated

The development branch contains authenticated seller API endpoints for owner-scoped business and listing operations. There is not yet a complete public sign-in/verification UI or seller dashboard connected to those endpoints. Seller registration and publishing must remain unavailable to customers until the hosting/session issue above is resolved and the full journey is tested.

## Release rule

Do not merge or deploy until all repository tests pass, the migration is reviewed and tested against a disposable/staging database, customer-session ownership is wired end-to-end, email delivery is explicitly configured, and the complete flow is tested on a real device in the intended hosting arrangement. No production migration, provider activation, live payment, custom-domain purchase, or release is authorized by this document.
