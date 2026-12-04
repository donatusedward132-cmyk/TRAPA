# TRAPA

**Imagine. Solve. Build.**

TRAPA is a practical problem-solving platform designed to help people turn real-world challenges into research questions, practical concepts, prototype plans and clear next steps.

## Starting problem areas

- Flood safety
- Clean water
- Healthcare access
- Home safety
- Energy
- Agriculture
- Night travel and worker safety
- Any additional problem area visitors choose to name

## Current website

The mobile-friendly website and installable Progressive Web App are configured in this repository for GitHub Pages. Confirm the live Pages deployment from the repository's Pages settings before sharing it publicly.

The problem brief builder lets visitors choose a starting area or name their own, then organises their answers into a planning document. Visitors can copy the brief, download it as a text file, or clear their answers and generated output from the page. It runs in the browser. The website also contains a prepared AI-request button that remains disabled until the private API is deployed, secured and configured.

**Important:** The live AI engine is not connected yet. The current website does not perform AI analysis or web research, verify claims, create accounts, or store submissions on a TRAPA server.

## Development status

1. Website and installable app shell — implemented.
2. Local problem brief builder — implemented.
3. Cloudflare Worker API scaffold, per-IP rate limiting, browser integration and automated tests — added under `worker/`; API is not yet deployed, and the website's AI request button remains disabled.
4. Live AI integration — pending private hosting and AI provider setup. See [docs/AI_DEPLOYMENT.md](docs/AI_DEPLOYMENT.md) for the secure deployment checklist.
5. Research retrieval with real source citations — planned.
6. Accounts, saved projects, and sustainable paid features — later milestones, after privacy and security review.

## Android build preparation

A Capacitor Android preview build is configured in GitHub Actions. It successfully generates a debug APK for device testing and an unsigned release Android App Bundle (AAB). The AAB is not signed and is not ready for Google Play submission. See [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md).

## Google Play preparation

See [docs/PLAY_STORE_PLAN.md](docs/PLAY_STORE_PLAN.md) for the Android release checklist. The Android preview has been packaged, but a signed release AAB, final store materials, owner verification and Play Console submission are still outstanding.

## Automated checks

GitHub Actions checks the Worker JavaScript syntax, runs API safety/request-validation tests, and verifies required app files on each push to `main`.

## Privacy and safety

Read [docs/PRIVACY_AND_SAFETY.md](docs/PRIVACY_AND_SAFETY.md) before enabling live AI. The current preview does not send or store the brief on a TRAPA server. Future AI requests will be sent to the configured AI provider.

- Never commit API keys or passwords.
- Keep provider credentials in server-side secrets.
- Add rate limits and abuse protection before public AI launch.
- Clearly label uncertainty and distinguish researched evidence from generated ideas.
- Validate high-risk concepts with qualified people before real-world testing.

TRAPA will grow step by step, with useful, safe, and trustworthy problem-solving at its centre.
