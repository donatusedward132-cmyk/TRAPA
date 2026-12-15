# TRAPA release readiness

Last reviewed: 13 December 2026 (customer account repository foundation and CI validation).

This checklist separates implemented work from features that have been tested in the live service. A code change or a green automated workflow is not, by itself, proof that a feature works for real users.

## Current release position

**Status: public preview / active development. Not ready for a broad public launch.**

The GitHub Pages website and Railway API are deployed. The website can create and export a problem brief and generate local planning worksheets. Those local templates are not live AI answers, web research, or verified recommendations.

## Phone push notifications — groundwork only

- [x] Added a service-worker push event handler with bounded notification text.
- [x] Restricted notification click navigation to the TRAPA app scope.
- [x] Added automated tests for malformed payloads and external-link rejection.
- [x] Added a separate, unapplied database migration for per-account push subscriptions.
- [x] Subscription schema stores encrypted endpoint and key fields, a unique SHA-256 endpoint hash, revocation state and account ownership.
- [x] Added a dedicated schema test and CI step; latest CI confirmation is pending.
- [x] Confirm the push-schema CI step passes in GitHub Actions workflow run #420.
- [ ] Implement verified account sessions before allowing subscription registration.
- [ ] Implement authenticated encryption/decryption and key rotation for subscription material.
- [ ] Configure VAPID keys and a secure server-side Web Push sender.
- [ ] Implement authenticated opt-in, opt-out and expired-endpoint cleanup.
- [ ] Connect sign-in/security events to generic push alerts without treating notifications as authentication.
- [ ] Test delivery on supported Android browsers and installed PWA.

**Important:** TRAPA cannot send real phone notifications yet. The migration is not applied; there is no subscription API, VAPID configuration or push-sending service. Android native push for a future Play Store app will require a separate Firebase Cloud Messaging integration.


## User accounts and cloud project storage — design foundation only

- [x] Drafted the account, one-time email challenge, hashed session and owner-scoped project schema in [migration 001](../worker/migrations/001_user_accounts_and_projects.sql).
- [x] Documented mandatory tenant-isolation, account deletion, export, privacy and rollout gates in [ACCOUNT_STORAGE_SECURITY.md](ACCOUNT_STORAGE_SECURITY.md).
- [x] Added a PostgreSQL account repository module for challenge creation/verification, hashed sessions, session revocation and owner-scoped project CRUD.
- [x] Added automated repository tests and GitHub Actions checks; workflow run #420 passed all 16 validation steps on 13 December 2026.
- [ ] Integrate the repository functions into customer API routes with feature flags disabled by default.
- [ ] Add per-IP and per-email authentication throttles, verified email delivery, session rotation and account recovery.
- [ ] Test cross-account isolation against a real staging PostgreSQL database using two independent test accounts.
- [ ] Select and configure a transactional email provider; none is configured.
- [ ] Review backups and apply the migration to staging, then production only with explicit owner approval.

**Important:** the repository module is code foundation only. Customer API routes are not integrated, the SQL migration remains unapplied, and public user accounts/cloud project storage are not available.

## Seven workstreams

### 1. Live AI service — integration deployed; provider quota currently blocks live answers

- [x] Secure, owner-operated provider setup steps are documented in [AI_PROVIDER_SETUP.md](AI_PROVIDER_SETUP.md).

- [x] Groq provider integration is in the API code and deployed.
- [x] Provider credentials are read only by the server, not the browser.
- [x] Automated tests cover provider success, provider errors, rate limits, and empty responses.
- [x] Production health check confirms at least one AI provider credential is configured (`aiConfigured: true`).
- [x] Production health check confirms PostgreSQL is connected.
- [x] Automated real-request smoke test confirms the API safely reports exhausted provider credits (HTTP 503); this is a pass-with-limitation, not a successful AI answer.
- [ ] Restore or obtain usable provider API capacity without enabling paid billing unless the owner explicitly approves it.
- [ ] Send a real request through the public website and confirm a successful answer.
- [ ] Confirm free-tier limits and spending controls before wider use.
- [ ] Keep the UI clear that answers are preliminary and not independently researched.

**Current blocker (last observed production request, 15 December 2026):** Groq returned HTTP 401 `invalid_api_key`; OpenAI returned HTTP 429 `credit_balance_exhausted`; no Gemini key variable was listed. Railway confirms the `GROQ_API_KEY` variable name exists, but its secret value is hidden. The owner has reported replacing a key, but a newer deployment and successful end-to-end request have not yet been observed. Do not create more variables or assume the replacement worked; verify the current deployment and test one fictional brief after the key change is deployed.

**Exit condition:** a real end-to-end request returns a useful answer, with no secret exposed and safe failure behaviour verified.

### 2. Solution quality and evidence — framework documented; validation remains

- [x] The AI instructions separate user claims, assumptions, unknowns, and research questions.
- [x] They prohibit invented citations and false claims of browsing or verification.
- [x] The Night Safety pilot worksheet and problem-solving standard are documented.
- [x] A representative eight-area quality test matrix and scoring rubric are documented in [QUALITY_TEST_MATRIX.md](QUALITY_TEST_MATRIX.md).
- [x] The Smart Recommendations product specification and safety/acceptance gates are documented in [SMART_RECOMMENDATIONS.md](SMART_RECOMMENDATIONS.md).
- [ ] Execute the matrix against live AI responses and record reviewer decisions for every case.
- [ ] Add structured quality checks for practicality, accessibility, maintenance, cost drivers, failure modes, and safety.
- [ ] Implement reliable source retrieval and citations before claiming live research.
- [ ] Have qualified reviewers assess high-risk solution categories before promoting those workflows.

**Exit condition:** representative outputs pass documented quality and safety review; research claims are supported by real sources.

### 3. User accounts — founder sign-in groundwork only

- [x] A private founder GitHub OAuth flow has code and automated security tests.
- [ ] Complete a real GitHub OAuth sign-in test using the authorised founder account.
- [ ] Implement normal-user registration, sign-in, sign-out, session expiry, and account recovery.
- [ ] Add account security, abuse controls, and privacy-safe account deletion.
- [ ] Do not describe founder-only sign-in as a customer account system.

**Exit condition:** a normal user can securely create, access, recover, and delete their account.

### 4. Online project storage — local tools only

- [x] Visitors can build and export a brief locally in their browser.
- [x] PostgreSQL is connected to the Railway service.
- [ ] Design project ownership and access rules before storing user-created projects.
- [ ] Implement authenticated create, read, update, and delete operations.
- [ ] Add backups, retention rules, and deletion tests.
- [ ] Test that one user cannot read or change another user's projects.
- [ ] Clearly distinguish local device saving from cloud synchronisation.

**Exit condition:** projects persist across devices for the signed-in owner, with isolation, backup, and deletion verified.

### 5. Privacy, safety, and operations — baseline safeguards; launch review remains

- [x] The website discloses that an AI request sends the brief to the configured provider after explicit consent.
- [x] The API uses origin checks, request validation, rate limiting, and safe provider error messages.
- [x] Both AI solve requests and early-access registration enforce a 12 KB request-body limit, including streamed bodies without a trustworthy Content-Length header; an oversized-registration regression test passes.
- [x] Privacy and safety development notes are published.
- [ ] Complete a full privacy notice covering collected data, service providers, purposes, retention, user rights, and contact/deletion procedures.
- [ ] Review provider terms, data retention, and applicable privacy laws in intended launch countries.
- [ ] Add a practical contact and unsafe-response reporting process.
- [ ] Review rate limiting for multi-instance deployment and monitor abuse and service health.
- [ ] Complete a security review before collecting normal-user accounts or private projects.

**Exit condition:** users can understand data handling, exercise privacy requests, report problems, and the service has operational safeguards.

### 6. Payments and founder dashboard — not connected

- [x] The founder page says payments are not connected and does not invent an available balance.
- [ ] Choose a supported payment provider after confirming business eligibility and payout options.
- [ ] Obtain explicit approval before enabling any paid service or billing commitment.
- [ ] Implement checkout, verified payment webhooks, refunds/cancellations, and subscription status if subscriptions are chosen.
- [ ] Build an earnings view from verified provider records, including fees and payout status.
- [ ] Confirm a lawful and workable payout method before accepting customer money.
- [ ] Publish pricing, cancellation, refund, and support terms before charging users.

**Exit condition:** a test payment, refund, subscription status, and payout reconciliation work end-to-end. Never display money as TRAPA-held funds unless that is actually how the provider operates.

### 7. Ethical advertising — specification only; no ads active

- [x] Documented free-core/optional-advertising principles and prohibited hidden charges in [AD_MONETIZATION_SAFETY.md](AD_MONETIZATION_SAFETY.md).
- [x] Prohibited ads from interrupting safety-critical advice or targeting users from private problem briefs and sensitive information.
- [ ] Select an advertising provider only after checking South African/business eligibility, payout support, terms and policy requirements.
- [ ] Complete privacy, SDK/data-flow, consent, disclosure and applicable-law reviews before integration.
- [ ] Implement clearly labelled, non-disruptive placements with consent-aware loading and a no-ad fallback.
- [ ] Verify provider reporting, invalid-traffic safeguards, payout thresholds, fees and reconciliation.
- [ ] Test consent refusal/withdrawal, ad blockers, no-fill, network failures, accessibility and safety-critical journeys.
- [ ] Obtain explicit owner approval before serving ads to real users.

**Important:** No advertising provider or SDK is configured. App opens do not earn a guaranteed dollar; revenue, if any, is variable and depends on eligible ad delivery and provider rules. No TRAPA advertising earnings or payouts are verified.

### 8. End-to-end testing and controlled launch — preview deployed; full journey not tested

- [x] Automated GitHub validation and API smoke-test workflows are in place.
- [x] The website is available as a preview and can be installed as a PWA from a supported browser.
- [ ] Test the full journey on common Android phones and desktop browsers.
- [ ] Test accessibility, slow connections, offline behaviour, and recovery from provider/database failures.
- [ ] Test account, project, privacy, payment, and support journeys after those features exist.
- [ ] Run a controlled pilot with a small number of invited users and a clear feedback process.
- [ ] Fix critical defects before public promotion.
- [ ] Consider a Play Store release separately; the current PWA is not a Play Store app.

**Exit condition:** critical user journeys pass, high-severity defects are resolved, support and privacy processes are operational, and the owner approves the launch.

## Latest automated verification — 11 December 2026

The latest code and documentation commits passed GitHub Actions:

- [Validate TRAPA](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48788467786) — success on commit `5dd1441d2d8449797a6efa5757c3bb384803a14e`.
- [TRAPA API smoke test](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48788382574) — success.
- Worker test suite — 46 tests passed; service-worker cache-boundary suite — 5 tests passed.
- The Android workflow previously completed the debug APK and unsigned release AAB builds, uploaded the preview artifact, and passed archive, application-ID, and launcher checks. Emulator/physical-device runtime behaviour remains unverified.

These checks cover only the automated behaviours described by the workflows. They do not verify a live AI provider response, real-user privacy journey, payment flow, or broad-launch readiness. Early-access registration remains disabled until the removal process is verified.

## Latest Smart Recommendations code verification — 11 December 2026

The Smart Recommendations backend prompt and its regression assertions were committed and validated:

- Commit `517cad22b915a743490b4d2f04f915674db0e3c7` adds the recommendation structure to the AI prompt: one best next step, alternatives, requirements, cost drivers without invented prices, maintenance, risks/safeguards, first action, and appropriate helper categories.
- Commit `f62b323a176dd5189c25efd252ff28fa795df3a8` adds regression assertions against invented organisations, prices, endorsements, and pay-to-rank.
- [Validation run 48791336425](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48791336425) completed successfully; Worker tests, service-worker tests, JavaScript syntax checks, and required-file checks passed.
- [API smoke test 48791336312](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48791336312) completed successfully as a service-availability check. Its live AI request returned HTTP 503 because the provider account has no available API credits; the workflow passed by confirming TRAPA reports this limitation safely. It did not verify a generated answer.
- The API health endpoint returned HTTP 200 with the database connected and `aiConfigured: true`. That flag indicates provider configuration, not usable credits.
- The prompt change is in the repository source. A successful live deployment and end-to-end Smart Recommendations answer are not yet verified.

## Latest advertising privacy regression verification — 11 December 2026

- Commit `1ab854dac2277dbc8354dbbaaed04b0784d79d6e` corrected over-escaped regular expressions in `scripts/ad-safety.test.mjs`; the privacy policy itself was not weakened.
- [Validation run 48869980626](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48869980626) completed successfully. All workflow steps passed, including Worker tests, frontend response safety, local project storage, account migration contract, encrypted push schema, service-worker cache boundaries, advertising privacy/approval tests, and required-file checks.
- This is an automated repository validation result only. It does not activate advertising, confirm live AI credits, apply database migrations, or establish customer accounts or cloud project storage.

## Important current limitations

- Live AI answers are not verified as working until the configured OpenAI account has usable API capacity and a real end-to-end request succeeds.
- The current local brief and planning worksheets are templates, not researched or expert-approved designs.
- Normal customer accounts and cross-device project storage are not available.
- Payments, subscriptions, earnings, and withdrawals are not connected.
- A passing automated test proves only the behaviour covered by that test; it does not certify the whole product.

## Owner approvals

Routine code checks and documentation updates do not require action from the owner. Account credentials, provider keys, paid services, payment arrangements, legal declarations, and public launch decisions require the owner's own secure action or explicit approval. Never send passwords, API keys, bank details, or signing keys in chat.

## Release rule

Do not announce TRAPA as fully AI-powered, as offering cloud-saved user projects, as collecting customer payments, or as Play Store-published until each relevant feature has been implemented and independently tested end-to-end. Update this checklist only when a milestone is actually verified.

## Android preview verification update — 11 December 2026

- The Android workflow completed the debug APK build and unsigned release AAB build, and uploaded the `trapa-android-preview-builds` artifact for commit `f86ec6fb4fa448c671083c7c7eb1a9c9a2568329`.
- The emulator install-and-launch step failed because the runner never created `emulator-5554`; repeated ADB checks found no device and the step timed out. This is an emulator-runner limitation, not evidence that the APK itself is defective.
- To avoid reporting a permanently failing emulator check as an app defect, the workflow was changed to validate APK archive integrity, the application ID, and launcher activity instead. The validation workflow passed for the workflow change; the updated Android build/package-validation run subsequently completed successfully.
- The updated Android workflow completed successfully for commit `a2dc1461f90c38accdbdf6aaa01dc8d2def5a9d3`: debug APK build, unsigned release AAB build, preview artifact upload, APK archive integrity, application ID, and launcher activity checks all passed. The artifact is `trapa-android-preview-builds` (about 5.2 MiB; expires 25 December 2026).
- Latest validation passed all 46 Worker tests and all 5 service-worker cache-boundary tests; website JavaScript syntax and required PWA files also passed. The API smoke-test workflow passed.
- The build instructions and remaining runtime-test limitation are documented in [ANDROID_PREVIEW.md](ANDROID_PREVIEW.md). The AAB remains unsigned and is not Play Store ready.

The Android package build is useful progress, but it does not remove the live AI, quality, privacy, account, payment, or launch blockers listed above.


## Latest repository validation — 11 December 2026

- GitHub validation run [48791865798](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48791865798) completed successfully.
- This confirms the automated validation workflow passed. It does not change the live AI status: the latest observed `/api/solve` request returned HTTP 503 because the configured provider had no available API credits.
- Railway project inspection remains unavailable through the connected account due to insufficient project role permissions; do not infer current service variables or deployment state from that limitation.


## Latest provider-response hardening verification — 11 December 2026

- Commit `a72c832dee63f85325838d46a44dda62c604407e` adds a bounded streaming reader for AI provider responses. It rejects responses larger than 256 KiB before JSON parsing, including when the upstream response omits Content-Length.
- Commit `fc232898ee08eac121aab63a7a32d566a1a90fde` adds a regression test for oversized provider response bodies.
- [Validation run 48798327286](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48798327286) passed: 52 Worker tests, 5 service-worker tests, JavaScript syntax checks, HTML/accessibility checks, and required app-file checks.
- [API smoke test 48798327249](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48798327249) passed health and browser CORS checks. The live solve request returned HTTP 503 because the configured provider has no available API credits; the workflow passed only because it verified this safe failure response.
- These are automated repository validation and production endpoint smoke checks, not a full independent security audit or proof of a successful AI answer.

## Founder OAuth response-size hardening — 11 December 2026

- Commit `9c27dcca9418f86386fa231fff98020f3623517a` applies the bounded streaming JSON reader to GitHub's OAuth token and user-profile responses, limiting each to 64 KiB. Oversized or malformed upstream responses fail closed through the existing generic sign-in error path.
- Commit `817cfe3d60d4b7b9338ef5d547b94e6391b36678` adds a regression test proving an oversized OAuth token response does not create a founder session and clears the temporary OAuth state cookie.
- [Validation run 48798980110](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48798980110) completed successfully: 53 Worker tests passed, 5 service-worker tests passed, and JavaScript, HTML/accessibility, and required-file checks passed.
- [API smoke test 48798980160](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48798980160) passed the live API health and CORS checks. The live AI request still returned HTTP 503 because the provider account has no available API credits; the smoke test passed only by verifying this safe failure.
- This code change is validated in GitHub CI. Do not assume it is deployed until the hosting deployment is independently confirmed. These checks are not a full independent security audit.

## Additional founder OAuth profile-response test — 11 December 2026

- Commit `fe17b3db5c3bb396151cc35a56f805a2c5f711ae` adds a second regression test for an oversized GitHub user-profile response, complementing the oversized token-response test. Both paths must fail safely and clear the temporary OAuth state cookie without issuing a founder session.
- [Validation run 48799404904](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48799404904) completed successfully: 54 Worker tests passed, 5 service-worker tests passed, and the website syntax, HTML/accessibility, and required-file checks passed.
- [API smoke test 48799404694](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48799404694) completed successfully as a service health/CORS/safe-failure check. It does not demonstrate a working live AI answer; the provider-credit limitation remains.
- These results verify automated tests against repository code. Deployment of the latest code and a full independent security audit remain unverified.


## Latest website and Android preview verification — 11 December 2026

- Website frontend commit `06e5b09672b061b594b84580a7c165a3c3472391` adds bounded streaming JSON reads for browser API responses and request timeouts for AI solve (20 seconds) and early-access registration (10 seconds). When a response exceeds the configured byte limit, the reader cancels the stream instead of buffering the full response.
- GitHub Pages deployment run [48803080626](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48803080626) completed successfully for the website change.
- Android preview run [48803080643](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48803080643) completed successfully. Both Gradle builds reported BUILD SUCCESSFUL: the debug APK and unsigned release AAB were built and uploaded as the `trapa-android-preview-builds` artifact.
- The Android workflow verified APK archive integrity and confirmed application ID `com.trapa.app` with launcher activity `com.trapa.app.MainActivity` labelled `TRAPA`. It did not verify install-and-launch behaviour on a physical device or emulator.
- The AAB is unsigned. A production signing configuration, secure signing-key custody, device testing, and Play Console review are still required before Play Store publication.
- The successful Android build does not change the AI blocker: the last observed production solve request returned HTTP 503 because the provider account had no available API credits. A real Groq key and successful end-to-end AI test remain required.
- These workflow checks are limited automated verification, not a full independent security audit or broad release approval.

## Latest security and Android build verification — 11 December 2026

- Commit [`bab3f160ab4c878bce86c62ae3aa8d9073c5a960`](https://github.com/donatusedward132-cmyk/TRAPA/commit/bab3f160ab4c878bce86c62ae3aa8d9073c5a960) makes the browser's bounded response reader preserve its safe size-limit error even if stream cancellation itself fails.
- Commit [`38dce210f03616d96c5878e26daea13f0863c91a`](https://github.com/donatusedward132-cmyk/TRAPA/commit/38dce210f03616d96c5878e26daea13f0863c91a) adds a regression test for that cancellation-failure case.
- [Validation run 48823202390](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48823202390) completed successfully: 56 Worker tests, 6 frontend API-response safety tests, and 5 service-worker tests passed (67 total; zero failures).
- [Website deployment run 48823199185](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48823199185) completed successfully for the bounded-reader code change.
- [Android preview run 48823198964](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48823198964) completed successfully. Both the debug APK and unsigned release AAB built successfully; the uploaded `trapa-android-preview-builds` artifact is about 5.2 MiB and expires 25 December 2026. APK archive integrity and application ID `com.trapa.app` were verified.
- The Android workflow did not perform a physical-device or emulator install-and-launch test. The AAB remains unsigned and is not ready for Play Store submission.
- These results verify the named automated checks and builds only. They do not prove live AI answers, payment readiness, account journeys, or completion of an independent security audit.


## Latest production configuration review — 11 December 2026

A read-only inspection of the active Railway backend project and production environment confirmed:

- The `trapa-api` service and PostgreSQL service are live; the environment reported no service issues at the time of inspection.
- The API deployment reported a successful deployment status. The public health endpoint had returned HTTP 200 in the latest observed logs, and the database connection was healthy.
- The deployed backend source already contains the Groq provider integration, with server-side key handling and a default model. No new Groq integration code is required.
- The production API service does **not** currently have a `GROQ_API_KEY` or `GEMINI_API_KEY` variable configured. The configured OpenAI provider has repeatedly returned HTTP 429 `insufficient_quota`; real `/api/solve` requests consequently return HTTP 503 with a safe temporary-unavailability message.
- The health flag `aiConfigured` must not be treated as proof that a provider has usable credits or that live AI answers work.
- No payment provider, subscription flow, or payout method has been verified as configured. TRAPA has not been verified to receive or hold customer funds.

**Next activation gate:** the owner must create a provider key and add it directly to Railway as `GROQ_API_KEY`. Never send the key through chat, commit it to GitHub, or expose it in logs. Do not enable paid billing without explicit owner approval. After the key is configured, run a real public solve request and review the answer, recommendation quality, and safe-failure behaviour before describing live AI as operational.

This is a read-only configuration check, not a full security audit. It does not change the release status or remove the account, project-storage, privacy, payment, device-testing, and controlled-launch blockers above.


## Latest provider configuration verification — 12 December 2026

- Railway's read-only service description confirmed the production `trapa-api` service is live and has `OPENAI_API_KEY` and `OPENAI_MODEL` variable names configured. No Groq or Gemini key variable is present. Secret values were not read or exposed.
- Both TRAPA documentation validation runs for the recent AI-provider and release-readiness updates completed successfully.
- The production solve request remains blocked by the provider account's no-available-credits response. Check the OpenAI Platform account associated with the configured key; do not add payment details, enable paid billing, or upgrade without explicit owner approval.
- The duplicate Railway project inventory was reviewed: one project contains the public website service, and the other contains the live API and PostgreSQL services. No service or database changes were made.
