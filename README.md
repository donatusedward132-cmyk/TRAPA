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

The private API is deployed on Railway at `https://trapa-api-production.up.railway.app`. Its health endpoint and browser preflight/CORS checks respond successfully. A healthy API response only confirms that the service is reachable; it does not prove that an AI provider can complete a request.

**Live AI answers are not yet operational.** The latest recorded production solve request (15 December 2026) showed that Groq rejected the configured server-side `GROQ_API_KEY` with `401 invalid_api_key`; OpenAI also returned an exhausted-credit error (`credit_balance_exhausted`), and no Gemini key was configured. Railway's variable-name inspection confirms that `GROQ_API_KEY` exists, but secret values are hidden and cannot be verified by inspection. A later key replacement has not yet been confirmed by a new deployment and successful end-to-end request. A live AI answer will only be considered ready after a provider accepts its credential and a real end-to-end request succeeds. A ChatGPT subscription does not automatically include API credits.

The website requires the visitor to actively consent before sending a brief to the AI provider. Responses, when available, are preliminary AI-generated ideas; web research and independent fact verification are not enabled. Provider credentials stay server-side and must never be placed in the website code or shared in chat.

## Release readiness

See [docs/RELEASE_READINESS.md](docs/RELEASE_READINESS.md) for the current seven-workstream checklist, verified capabilities, remaining blockers, and launch exit conditions.

See [docs/FEBRUARY_2027_LAUNCH_PLAN.md](docs/FEBRUARY_2027_LAUNCH_PLAN.md) for the dated, gated plan targeting a controlled release by 28 February 2027. It distinguishes deployed code from features that have passed real end-to-end testing.

## Current development milestones

1. Website and installable app shell — implemented.
2. Local problem brief builder and save/copy functions — implemented.
3. Railway API service and server-side credential handling — deployed.
4. Browser origin checks, request validation, rate limiting and safety tests — implemented.
5. Live provider response — Groq fallback code deployed; provider key configuration and a successful end-to-end test are still pending.
6. Research retrieval with reliable source citations — not yet implemented.
7. Accounts, saved projects, builder connections and sustainable paid features — later milestones, after privacy and security review.

## Release direction: website first

The online website is TRAPA's main first release. People can open it directly in a browser, and Android users can optionally install it from Chrome as a Progressive Web App (PWA). This avoids requiring a Play Store account or store fee to start using the preview. We will focus on improving and testing the website before considering a separate Play Store release.

Android preview builds are retained for technical testing only. The debug APK is not a public release, and the unsigned release bundle is not ready for Google Play. A signed release, store materials, owner verification and Play Console submission would be separate later steps, only if the owner chooses to pursue them. See [docs/ANDROID_PREVIEW.md](docs/ANDROID_PREVIEW.md).

## Problem-solving standard

TRAPA's evidence discipline, solution comparison method and Night Safety pilot safeguards are documented in [docs/PROBLEM_SOLVING_STANDARD.md](docs/PROBLEM_SOLVING_STANDARD.md). The standard requires clear separation of user claims, verified evidence, assumptions and unknowns; it does not claim live research is available. The practical [Night Safety Pilot Worksheet](docs/NIGHT_SAFETY_PILOT_WORKSHEET.md) helps teams record local concerns, consult affected people responsibly, compare options and define safe measures.

## Privacy and safety

Read [docs/PRIVACY_AND_SAFETY.md](docs/PRIVACY_AND_SAFETY.md). Never commit API keys, passwords, billing details or signing keys. Keep provider credentials in server-side secrets. Do not submit passwords, identity numbers, payment details or sensitive personal information.

TRAPA suggestions are not professional certification. High-risk concepts must be checked with qualified local professionals before anyone acts on them.
