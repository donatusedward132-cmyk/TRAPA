# Customer Account Pre-Launch Security Review

Status: source-code review only; no production settings or data were changed. Findings below describe the inspected main-branch implementation as of 13 December 2026.

## Findings to resolve before customer accounts

### 1. Rate limiting is process-local
The Railway adapter keeps rate-limit counters in a JavaScript Map. This is bounded, but counters are lost on restart and are not shared between replicas. It is not sufficient as the sole production control for public account endpoints. Use a shared limiter with explicit per-IP and per-normalized-email policies, and fail closed if it is unavailable.

### 2. Email delivery is not integrated
The account repository can create a challenge and return its raw token to its caller, but there is no approved transactional email sender wired into the application. Do not expose the token in a browser response or logs. Keep sign-in request routes disabled until a server-only sender is configured and tested.

### 3. Account schema is not live
The account migration exists as source code but is not applied by application startup. Do not run it against production as part of routine deployment. Stage it against a separate database and verify backup/restore first.

### 4. Cookie-authenticated browser requests need CORS and CSRF design
The current Worker CORS response does not advertise credentialed requests. Before using the __Host-trapa_session cookie from the GitHub Pages frontend, define the exact allowed origins, credential handling, and explicit Origin/CSRF checks for state-changing requests. Never use wildcard origins with credentials.

### 5. Challenge failed-attempt handling needs a precise design
The repository rejects expired, consumed, or non-eligible challenge records and consumes a valid challenge transactionally. However, a completely unknown token cannot identify a challenge row to increment its failed_attempts counter. Protect unknown-token guesses with shared endpoint throttles; do not claim the database counter alone limits arbitrary invalid-token attempts. Test concurrent valid-token verification to confirm exactly one session can be issued.

### 6. Founder dashboard exposes stored early-access email addresses
The current founder dashboard is designed to show the early-access list to an authorised founder. Before collecting any more addresses, verify founder OAuth configuration, access controls, retention/deletion process, and whether the list is still needed. Do not enable early-access collection until users have a clear privacy notice and a working removal route.

### 7. Production AI availability is separate from account readiness
A configured API key does not prove that the provider has available credits or capacity. Health checks should not be interpreted as proof that AI solve requests will succeed. Keep provider errors generic to users and avoid logging prompts or secrets.

## Verification checklist

- [ ] Shared rate limiter configured and tested across multiple application instances.
- [ ] Email sender approved, domain authenticated, delivery and failure paths tested.
- [ ] Account migration applied only to staging; backup restore demonstrated.
- [ ] Cookie credentials, exact CORS allowlist, and CSRF/Origin protections tested in real browsers.
- [ ] Challenge replay/concurrency and invalid-token throttling tests pass.
- [ ] Early-access collection and dashboard access reviewed; export/removal available.
- [ ] Privacy notice, retention schedule, and incident response process published.
- [ ] Founder explicitly approves production migration and account launch.

No item in this review authorises production changes, customer email delivery, public registration, or paid services.
