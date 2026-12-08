# TRAPA

**Imagine. Solve. Build.**

TRAPA is an early-stage problem-solving platform designed to help people turn real-world challenges into clear problem briefs, practical solution directions, research questions and safe next steps.

## First project: Night Safety

TRAPA's first test project focuses on making walking and travelling after dark safer. It considers issues such as poor street lighting, isolated routes, safe transport, and access to help. The initial test is a planning exercise, not a validated safety intervention.

Other starting areas include flood safety, clean water, healthcare access, home safety, energy, agriculture and other real-world problems.

## Live preview

Website: https://donatusedward132-cmyk.github.io/TRAPA/

The website is published through GitHub Pages and includes an installable Progressive Web App shell. Visitors can create a structured problem brief in their browser, add optional source notes or links they already have, then copy or download it. If they choose the AI feature and give consent, those notes are included in the brief sent to the configured AI provider; TRAPA does not claim to have independently checked them.

## Install TRAPA on Android

You can use TRAPA as a website without creating an account or paying a Play Store fee. On an Android phone, open the live preview link above in Google Chrome, open Chrome's three-dot menu, then select **Install app** or **Add to Home screen** if Chrome offers it. Follow the phone's confirmation prompt; TRAPA should then appear among your apps. The exact menu wording can vary by Chrome version and device. This installs the website app (PWA), not a Play Store release.

## AI service status

The private API is deployed on Railway at `https://trapa-api-production.up.railway.app`. Its health endpoint responds successfully and reports that the required AI settings are present. Browser preflight/CORS checks also pass.

**The live AI answer test is currently blocked by the OpenAI API account's exhausted credit balance** (provider error: `insufficient_quota / credit_balance_exhausted`). The AI service cannot return answers until API billing/credits are available. A ChatGPT subscription does not automatically include API credits.

The website requires the visitor to actively consent before sending a brief to the AI provider. Responses, when available, are preliminary AI-generated ideas; web research and independent fact verification are not enabled.

## Current development milestones

1. Website and installable app shell — implemented.
2. Local problem brief builder and save/copy functions — implemented.
3. Railway API service and server-side credential handling — deployed.
4. Browser origin checks, request validation, rate limiting and safety tests — implemented.
5. Live provider response — pending available OpenAI API credits and a successful end-to-end test.
6. Research retrieval with reliable source citations — not yet implemented.
7. Accounts, saved projects, builder connections and sustainable paid features — later milestones, after privacy and security review.

## Android and Google Play

The repository includes a GitHub Actions workflow that prepares Android preview builds. A debug APK is for device testing; an unsigned release bundle is not ready for Google Play. A signed release, store materials, owner verification and Play Console submission remain outstanding. See [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md).

## Problem-solving standard

TRAPA's evidence discipline, solution comparison method and Night Safety pilot safeguards are documented in [docs/PROBLEM_SOLVING_STANDARD.md](docs/PROBLEM_SOLVING_STANDARD.md). The standard requires clear separation of user claims, verified evidence, assumptions and unknowns; it does not claim live research is available. The practical [Night Safety Pilot Worksheet](docs/NIGHT_SAFETY_PILOT_WORKSHEET.md) helps teams record local concerns, consult affected people responsibly, compare options and define safe measures.

## Privacy and safety

Read [docs/PRIVACY_AND_SAFETY.md](docs/PRIVACY_AND_SAFETY.md). Never commit API keys, passwords, billing details or signing keys. Keep provider credentials in server-side secrets. Do not submit passwords, identity numbers, payment details or sensitive personal information.

TRAPA suggestions are not professional certification. High-risk concepts must be checked with qualified local professionals before anyone acts on them.
