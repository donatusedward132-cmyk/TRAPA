# TRAPA — February 2027 controlled-launch plan

Target: **a controlled public release by 28 February 2027**, only if the release gates below pass.

This is a delivery target, not a promise. A website being online is not the same as a dependable product. If a safety, privacy, or reliability gate fails, delay the launch rather than presenting unfinished features as ready.

## What the February release means

The first release should be a clearly labelled problem-solving preview that people can use to:
- describe a real-world challenge;
- create and export a structured problem brief;
- explore preliminary AI-generated solution directions only if the AI service has passed its live end-to-end and quality gates;
- understand what is and is not verified;
- use the published feedback route once a monitored contact and review process is in place.

The public early-access registration form is currently closed. It is not part of the release scope unless a working removal process, privacy notice and support process are implemented and tested first. Do not advertise sign-ups while registration is disabled.

It does **not** promise customer accounts, cross-device project sync, live web research, professional certification, paid subscriptions, withdrawals, or a Play Store listing. Those features remain separate milestones.

## Delivery sequence

### 11–20 December 2026 — make live AI work
- [x] Deploy the provider fallback integration and automated tests.
- [ ] Owner adds a Groq API key directly in Railway as `GROQ_API_KEY`; never send the key in chat or commit it.
- [ ] Confirm the provider's current free-tier limits and spending controls.
- [ ] Run a real, non-sensitive end-to-end solve request through the public website.
- [ ] Record the actual response quality, latency, and failure behaviour.

**Gate:** the live solve request succeeds without exposing credentials. If no provider is available, keep AI disabled and retain the honest local preview.

### 21 December 2026–10 January 2027 — check solution quality
- [ ] Run all eight cases in `QUALITY_TEST_MATRIX.md` against the live provider.
- [ ] Review outputs for usefulness, practicality, accessibility, cost assumptions, failure modes, and safety.
- [ ] Reject fabricated facts, citations, prices, claims of testing, and professional guarantees.
- [ ] Fix and retest any high-severity issue.

**Gate:** every test case has a recorded review; serious safety or truthfulness failures are fixed before pilot use.

### 11–24 January 2027 — prepare a safe pilot
- [ ] Complete the public privacy notice, including data purposes, service providers, retention, user rights, and a working contact/removal route for early-access emails.
- [ ] Confirm the early-access list can be managed and deletion requests can be honoured.
- [ ] Test the complete website journey on Android Chrome and desktop, including slow and interrupted connections.
- [ ] Check accessibility, form validation, install instructions, local saving, export, and recovery from AI errors.
- [x] Prepare a short feedback worksheet in [PILOT_FEEDBACK_TEMPLATE.md](PILOT_FEEDBACK_TEMPLATE.md); the owner still needs to arrange a safe feedback contact and review process.

**Gate:** privacy and support information is understandable and the key preview journeys work on real devices.

### 25 January–14 February 2027 — invite a small pilot
- [ ] Invite a small, manageable group of people to try the preview voluntarily.
- [ ] Ask testers to use non-sensitive example problems; do not request exact home addresses, live routes, identity numbers, or payment details.
- [ ] Collect feedback on whether the brief and plans are understandable and genuinely useful.
- [ ] Track defects and fix critical issues before inviting more users.

**Gate:** no unresolved critical safety, privacy, or data-loss defects; pilot feedback supports a useful first release.

### 15–28 February 2027 — controlled public release decision
- [ ] Re-run automated validation and live API smoke tests.
- [ ] Confirm the live AI provider is still available and monitor rate limits and failures.
- [ ] Review the final website wording so unavailable features are not advertised as working.
- [ ] Confirm the owner approves the public announcement.
- [ ] Publish the controlled release and monitor feedback.

**Gate:** release only when the preceding gates pass. Otherwise publish no launch claim and move the date.

## Revenue is a separate workstream

A public release does not automatically create income. TRAPA currently has no connected customer billing or payout provider and no verified earnings balance. Before charging anyone, the owner must approve a suitable provider and payout arrangement; then checkout, payment verification, refunds/cancellations, pricing terms, and reconciliation must be implemented and tested. Do not accept money until those controls are ready.

## Owner-only actions

The owner must personally complete secure account actions such as adding provider secrets, approving any paid service, choosing payment/payout arrangements, making legal declarations, and approving the public launch. ChatGPT can prepare code, documentation, tests, and instructions, but cannot independently access private accounts, spend money, or guarantee a launch date.

## Current verified starting point

As of 11 December 2026:
- GitHub Pages website and PWA shell are deployed.
- Railway API health endpoint responds.
- GitHub validation run `48791865798` completed successfully on 11 December 2026. The latest recorded suite passed all 46 Worker tests and all 5 service-worker cache-boundary tests; website JavaScript syntax and required PWA-file checks also passed. This validation run is not an end-to-end AI success test.
- The latest observed live AI attempt failed because the configured OpenAI API account returned `429 insufficient_quota / credit_balance_exhausted`; Groq and Gemini keys were not configured at that check.
- Live AI success, research retrieval, customer accounts, cloud project storage, payments, and payouts remain unverified or not implemented.

Update this plan only when a milestone has actually been tested and verified.
